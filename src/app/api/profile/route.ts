import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { computeCompletionScore, safeJsonArray } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import { horoscopeChanges, horoscopeView } from "@/lib/horoscope-fill";
import { withoutCoordinates } from "@/lib/privacy";
import { ageProblem, dateSchema, profileFields } from "@/lib/profile-rules";

export const runtime = "nodejs";

const required = (label: string, max = 100) => z.string().trim().min(1, `Add your ${label}.`).max(max).optional();
const optional = (max = 120) => z.string().trim().max(max).nullable().optional();
const frequency = z.enum(["No", "Occasionally", "Yes"]).optional();

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter a full name.").max(100).optional(),
  managedByLabel: z.string().trim().min(1).max(30).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
  heightCm: z.number().int().min(120, "Check the height.").max(220, "Check the height.").optional(),
  maritalStatus: z.enum(["Never Married", "Divorced", "Widowed", "Awaiting Divorce"]).optional(),
  religion: required("religion", 80),
  community: required("community"),
  motherTongue: required("mother tongue", 80),
  city: required("city"),
  state: required("state"),
  country: required("country"),
  education: required("education", 120),
  college: optional(160),
  profession: required("profession", 120),
  company: optional(160),
  annualIncomeLakhs: z.number().int().min(0).max(100_000).optional(),
  familyType: z.enum(["Nuclear", "Joint"]).optional(),
  familyValues: z.enum(["Traditional", "Moderate", "Liberal"]).optional(),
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
  siblingsCount: z.number().int().min(0).max(15).optional(),
  diet: z.enum(["Vegetarian", "Eggetarian", "Non-Vegetarian", "Vegan", "Jain"]).optional(),
  drinking: frequency,
  smoking: frequency,
  about: z.string().trim().max(1500, "Keep the introduction under 1,500 characters.").optional(),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  contactPhone: z.string().trim().regex(/^[+\d][\d\s-]{6,22}$/, "Enter a valid phone number.").nullable().optional(),
  contactEmail: z.string().trim().email("Enter a valid contact email.").max(254).nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
  profileStatus: z.enum(["ACTIVE", "HIDDEN"]).optional(),
  completeOnboarding: z.literal(true).optional(),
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

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(404, "Candidate profile not found.");
  return NextResponse.json({ profile: withoutCoordinates(user.candidate), horoscope: await horoscopeView(user.candidate) });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message || "Check the highlighted details.");

  const current = user.candidate;
  const { hobbies, completeOnboarding, ...fields } = parsed.data;
  if (current.profileStatus === "SUSPENDED" && fields.profileStatus !== undefined) {
    return fail(403, "Your profile's visibility is restricted by an administrator.");
  }

  const merged = {
    ...current,
    ...fields,
    hobbies: hobbies !== undefined ? JSON.stringify(hobbies) : current.hobbies,
  };
  if (fields.dateOfBirth !== undefined || fields.gender !== undefined || completeOnboarding) {
    const problem = ageProblem(merged.dateOfBirth, merged.gender);
    if (problem) return fail(400, problem);
  }
  if (completeOnboarding) {
    for (const [key, label] of Object.entries(ESSENTIALS)) {
      if (!merged[key as keyof typeof ESSENTIALS]) return fail(400, `Add your ${label} to finish.`);
    }
    if (merged.about.length < 40) return fail(400, "Write at least 40 characters about yourself to finish.");
  }

  // A verified badge vouches for identity, so changing identity details sends it back for review.
  const identityChanged = (["fullName", "gender", "dateOfBirth"] as const).some(
    (key) => fields[key] !== undefined && fields[key] !== current[key]
  );
  const birth = await horoscopeChanges(current.id, fields);
  if (!birth.ok) return NextResponse.json({ error: birth.message, field: birth.field }, { status: 400 });
  // Read by the calculation only; they are not columns.
  const { birthPlaceId: _placeId, birthPlaceCountry: _placeCountry, ...columns } = fields;
  // The score counts the core details from the moment a profile is shown, which may be this request.
  const onboardedAt = current.onboardedAt ?? (completeOnboarding ? new Date() : null);
  const { id: _id, ...result } = await prisma.$transaction(async (tx) => {
    const updated = await tx.candidateProfile.update({
      where: { id: current.id },
      data: {
        ...columns,
        ...birth.data,
        hobbies: merged.hobbies,
        completionScore: computeCompletionScore({ ...merged, onboardedAt }),
        ...(identityChanged && current.verificationStatus === "VERIFIED" ? { verificationStatus: "PENDING" } : {}),
        ...(completeOnboarding && !current.onboardedAt ? { onboardedAt } : {}),
      },
    });
    if (fields.fullName) await tx.user.update({ where: { id: user.id }, data: { fullName: fields.fullName } });
    if (completeOnboarding && !user.candidate!.preference) {
      const male = updated.gender === "Male";
      const age = new Date().getFullYear() - Number(updated.dateOfBirth.slice(0, 4));
      await tx.partnerPreference.create({
        data: {
          candidateId: updated.id,
          gender: male ? "Female" : "Male",
          minAge: Math.max(male ? 18 : 21, male ? age - 7 : age - 2),
          maxAge: Math.min(80, male ? age + 2 : age + 7),
          minHeightCm: 140,
          maxHeightCm: 200,
        },
      });
    }
    return updated;
  });
  return NextResponse.json({
    profile: { id: current.id, ...withoutCoordinates(result), hobbiesList: safeJsonArray(result.hobbies) },
    horoscope: birth.result,
  });
}
