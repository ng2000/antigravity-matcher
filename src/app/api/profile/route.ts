import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { COMMUNITIES_BY_RELIGION, COMMUNITY_OTHER, PREFER_NOT_TO_SAY } from "@/lib/constants";
import { normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import { locationChanges } from "@/lib/places";
import {
  communityRule, LIVE_REQUIREMENTS, lostRequirement, missingForLive, oldDefaultKeys, savedCleanUps, type RequirementKey,
} from "@/lib/profile-tiers";
import { voice } from "@/lib/voice";
import { getCurrentUser } from "@/lib/auth";
import { computeCompletionScore, safeJsonArray } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import { horoscopeChanges, horoscopeView } from "@/lib/horoscope-fill";
import { withoutCoordinates } from "@/lib/privacy";
import { ageProblem, dateSchema, profileFields, STORED_BLANK, storedBlanks } from "@/lib/profile-rules";

export const runtime = "nodejs";

/** A blank one of these is answered with "Add your … to finish" wording for the right person. */
const REQUIRED_TEXT: Record<string, string> = {
  religion: "religion",
  motherTongue: "mother tongue",
  city: "city",
  country: "country",
  education: "education",
  profession: "profession",
};
const required = (max = 100) => z.string().trim().min(1).max(max).optional();
const optional = (max = 120) => z.string().trim().max(max).nullable().optional();

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter a full name.").max(100).optional(),
  accountName: z.string().trim().min(2, "Enter your own name.").max(100).optional(),
  managedByLabel: z.string().trim().min(1).max(30).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
  heightCm: profileFields.heightCm.optional(),
  maritalStatus: profileFields.maritalStatus.optional(),
  children: profileFields.children.optional(),
  religion: required(80),
  community: profileFields.community.optional(),
  motherTongue: required(80),
  city: required(),
  cityId: profileFields.cityId.optional(),
  state: z.string().trim().max(100).optional(),
  country: required(),
  education: required(120),
  college: optional(160),
  profession: required(120),
  company: optional(160),
  annualIncomeLakhs: z.number().int().min(0).max(100_000).optional(),
  familyType: profileFields.familyType.optional(),
  familyValues: profileFields.familyValues.optional(),
  fatherOccupation: optional(),
  motherOccupation: optional(),
  birthTimeStatus: profileFields.birthTimeStatus.optional(),
  birthTime: profileFields.birthTime.optional(),
  birthTimeBand: profileFields.birthTimeBand.optional(),
  birthPlace: z.string().trim().max(100).nullable().optional(),
  birthPlaceId: profileFields.birthPlaceId.optional(),
  birthPlaceCountry: profileFields.birthPlaceCountry.optional(),
  gotra: z.string().trim().max(60).nullable().optional(),
  shareHoroscope: z.boolean().optional(),
  siblingsCount: profileFields.siblingsCount.optional(),
  diet: profileFields.diet.optional(),
  drinking: profileFields.drinking.optional(),
  smoking: profileFields.smoking.optional(),
  about: z.string().trim().max(1500, "Keep the introduction under 1,500 characters.").optional(),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  contactPhone: z.string().trim().max(40, PHONE_MESSAGE).nullable().optional(),
  contactEmail: z.string().trim().email("Enter a valid contact email.").max(254).nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
  profileStatus: z.enum(["ACTIVE", "HIDDEN"]).optional(),
  completeOnboarding: z.literal(true).optional(),
  confirmDetails: z.literal(true).optional(),
  familyAnswer: z.enum(["correct", "remove"]).optional(),
});

const ESSENTIALS = {
  religion: "religion",
  community: "community",
  motherTongue: "mother tongue",
  city: "city",
  state: "state",
  education: "education",
  profession: "profession",
} as const;

/** What "These are my details" must send again, so nothing is confirmed by leaving it alone. */
const CONFIRMED_IN_REQUEST = ["heightCm", "maritalStatus", "diet"] as const;

/** The preference a new member starts with. Religion, community and city only rank; none is essential. */
function startingPreference(p: { gender: string; dateOfBirth: string; religion: string; community: string; city: string }) {
  const male = p.gender === "Male";
  const age = new Date().getFullYear() - Number(p.dateOfBirth.slice(0, 4));
  const listed =
    p.community !== COMMUNITY_OTHER && p.community !== PREFER_NOT_TO_SAY &&
    Boolean(COMMUNITIES_BY_RELIGION[p.religion]?.includes(p.community));
  const one = (value: string) => JSON.stringify(value ? [value] : []);
  return {
    gender: male ? "Female" : "Male",
    minAge: Math.max(male ? 18 : 21, male ? age - 7 : age - 2),
    maxAge: Math.min(80, male ? age + 2 : age + 7),
    minHeightCm: 140,
    maxHeightCm: 200,
    religions: one(p.religion === "Other" || p.religion === "No religion" ? "" : p.religion),
    communities: one(listed ? p.community : ""),
    cities: one(p.city),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(404, "Candidate profile not found.");
  return NextResponse.json({ profile: withoutCoordinates(user.candidate), horoscope: await horoscopeView(user.candidate) });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const current = user.candidate;
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue?.path[0] ?? "");
    const message = REQUIRED_TEXT[field] ? `Add ${voice(current).whose} ${REQUIRED_TEXT[field]}.` : issue?.message;
    return fail(400, message || "Check the highlighted details.", undefined, field ? { field } : undefined);
  }

  const {
    hobbies, completeOnboarding, confirmDetails, familyAnswer, accountName,
    cityId, birthPlaceId, birthPlaceCountry, ...sent
  } = parsed.data;
  if (current.profileStatus === "SUSPENDED" && sent.profileStatus !== undefined) {
    const owner = voice(current).whose;
    return fail(403, `${owner[0].toUpperCase()}${owner.slice(1)} profile's visibility is restricted by an administrator.`);
  }

  // Family type, family values, brothers and sisters, drinking and smoking accept null, "not answered".
  const fields = storedBlanks(sent);
  if (fields.contactPhone !== undefined) {
    const typed = fields.contactPhone?.trim();
    fields.contactPhone = typed ? normalisePhone(typed) : null;
    if (typed && !fields.contactPhone) return fail(400, PHONE_MESSAGE, undefined, { field: "contactPhone" });
  }
  const cityRequirement = LIVE_REQUIREMENTS.find((item) => item.key === "city")!;
  const location = locationChanges(current, { cityId, city: fields.city, state: fields.state, country: fields.country });
  if (!location.ok) {
    const message = location.field === "city" ? cityRequirement.message(current) : `Add ${voice(current).whose} state.`;
    return fail(400, message, undefined, { field: location.field });
  }
  Object.assign(fields, location.data, savedCleanUps(current, fields));

  const merged = {
    ...current,
    ...fields,
    hobbies: hobbies !== undefined ? JSON.stringify(hobbies) : current.hobbies,
  };
  const speaker = voice(merged);
  if (fields.dateOfBirth !== undefined || fields.gender !== undefined || completeOnboarding) {
    const problem = ageProblem(merged.dateOfBirth, merged.gender);
    if (problem) return fail(400, problem, undefined, { field: "dateOfBirth" });
  }
  if (current.managedByLabel === "Self" && merged.managedByLabel !== "Self" && !accountName) {
    return fail(400, "Enter your own name.", undefined, { field: "accountName" });
  }

  const birth = await horoscopeChanges(current.id, { ...fields, birthPlaceId, birthPlaceCountry });
  if (!birth.ok) return fail(400, birth.message, undefined, { field: birth.field });

  if (completeOnboarding) {
    for (const [key, label] of Object.entries(ESSENTIALS)) {
      // A state belongs to India only, and some religions have no community question.
      if (key === "state" && merged.country.trim().toLowerCase() !== "india") continue;
      if (key === "community" && communityRule(merged.religion) === "hidden") continue;
      if (!merged[key as keyof typeof ESSENTIALS]) return fail(400, speaker.addToFinish(label), undefined, { field: key });
    }
    if (merged.about.length < 40) {
      const about = speaker.kind === "self" ? "yourself" : speaker.who;
      return fail(400, `Write at least 40 characters about ${about} to finish.`, undefined, { field: "about" });
    }
  }

  // "These are my details": members from before the check existed state the facts once.
  let removed: Partial<typeof STORED_BLANK> = {};
  if (confirmDetails) {
    const answeredNow = { ...merged, ...birth.data };
    const missing = (key: RequirementKey) => {
      const item = LIVE_REQUIREMENTS.find((entry) => entry.key === key)!;
      return fail(400, item.message(answeredNow), undefined, { field: key, step: item.step });
    };
    for (const key of CONFIRMED_IN_REQUEST) if (sent[key] === undefined) return missing(key);
    if (merged.maritalStatus !== "Never Married" && !sent.children) return missing("children");
    const gap = missingForLive(answeredNow).find((item) => item.key.startsWith("birth"));
    if (gap) return missing(gap.key);
    if (sent.visibleToBureaus === undefined) {
      return fail(400, "Select yes or no for marriage bureaus.", undefined, { field: "visibleToBureaus" });
    }
    const old = oldDefaultKeys(merged);
    if (old.length > 0 && !familyAnswer) {
      return fail(400, "Select These are correct or Not sure, remove them.", undefined, { field: "familyAnswer" });
    }
    if (familyAnswer === "remove") removed = Object.fromEntries(old.map((key) => [key, STORED_BLANK[key]]));
  }

  // The score counts the core details from the moment a profile is shown, which may be this request.
  const onboardedAt = current.onboardedAt ?? (completeOnboarding ? new Date() : null);
  const next = { ...merged, ...birth.data, ...removed, onboardedAt };
  if (current.onboardedAt) {
    const lost = lostRequirement(current, next);
    if (lost) {
      const item = LIVE_REQUIREMENTS.find((entry) => entry.key === lost)!;
      return fail(400, item.message(next), undefined, { field: lost, step: item.step });
    }
  }

  // A verified badge vouches for identity, so changing identity details sends it back for review.
  const identityChanged = (["fullName", "gender", "dateOfBirth"] as const).some(
    (key) => fields[key] !== undefined && fields[key] !== current[key]
  );
  // The account carries the profile's name only when the member made it for themselves.
  const userName =
    merged.managedByLabel === "Self"
      ? fields.fullName !== undefined || current.managedByLabel !== "Self" ? merged.fullName : undefined
      : accountName;

  const photoCount = await prisma.candidatePhoto.count({ where: { candidateId: current.id } });
  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.candidateProfile.update({
      where: { id: current.id },
      data: {
        ...fields,
        ...birth.data,
        ...removed,
        hobbies: merged.hobbies,
        completionScore: computeCompletionScore(next, photoCount),
        ...(identityChanged && current.verificationStatus === "VERIFIED" ? { verificationStatus: "PENDING" } : {}),
        ...(completeOnboarding && !current.onboardedAt ? { onboardedAt, detailsConfirmedAt: new Date() } : {}),
        ...(confirmDetails ? { detailsConfirmedAt: new Date() } : {}),
      },
    });
    if (userName) await tx.user.update({ where: { id: user.id }, data: { fullName: userName } });
    // People look for the other side, so the preference follows a corrected bride or groom.
    if (fields.gender && fields.gender !== current.gender) {
      await tx.partnerPreference.updateMany({
        where: { candidateId: current.id },
        data: { gender: fields.gender === "Male" ? "Female" : "Male" },
      });
    }
    let preference = null;
    if (completeOnboarding) {
      preference =
        (await tx.partnerPreference.findUnique({ where: { candidateId: current.id } })) ??
        (await tx.partnerPreference.create({ data: { candidateId: current.id, ...startingPreference(updated) } }));
    }
    return { updated, preference };
  });

  const { id: _id, ...result } = saved.updated;
  return NextResponse.json({
    profile: { id: current.id, ...withoutCoordinates(result), hobbiesList: safeJsonArray(result.hobbies) },
    horoscope: birth.result,
    // What the first view of Matches says it is showing.
    ...(saved.preference
      ? {
          preference: saved.preference,
          started: {
            gender: saved.preference.gender,
            minAge: saved.preference.minAge,
            maxAge: saved.preference.maxAge,
            religion: safeJsonArray(saved.preference.religions)[0] ?? null,
            community: safeJsonArray(saved.preference.communities)[0] ?? null,
            city: safeJsonArray(saved.preference.cities)[0] ?? null,
          },
        }
      : {}),
  });
}
