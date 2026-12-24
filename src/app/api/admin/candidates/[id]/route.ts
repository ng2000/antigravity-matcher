import { plainError } from "@/lib/field-errors";
import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import { locationChanges } from "@/lib/places";
import { LIVE_REQUIREMENTS, lostRequirement, savedCleanUps } from "@/lib/profile-tiers";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { horoscopeChanges, horoscopeView } from "@/lib/horoscope-fill";
import { withoutCoordinates } from "@/lib/privacy";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { refreshCompletionScore } from "@/lib/completion";
import { safeJsonArray } from "@/lib/matching";
import { ageProblem, dateSchema, profileFields, refuseLoosening } from "@/lib/profile-rules";
import { PROFILE_SELECT } from "@/lib/candidate-select";
import { calcAge } from "@/lib/matching";
import { contactPersonFor, sanitizeCandidateForViewer } from "@/lib/privacy";

export const runtime = "nodejs";

const schema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  managedByLabel: z.string().trim().min(1).max(30).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
  heightCm: z.number().int().min(120).max(220).optional(),
  maritalStatus: z.enum(["Never Married", "Divorced", "Widowed", "Awaiting Divorce"]).optional(),
  religion: z.string().trim().min(1).max(80).optional(),
  community: profileFields.community.optional(),
  children: profileFields.children.optional(),
  motherTongue: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  cityId: profileFields.cityId.optional(),
  state: z.string().trim().max(100).optional(),
  country: z.string().trim().min(1).max(100).optional(),
  education: z.string().trim().min(1).max(120).optional(),
  college: z.string().trim().max(160).nullable().optional(),
  profession: z.string().trim().min(1).max(120).optional(),
  company: z.string().trim().max(160).nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(100000).optional(),
  familyType: z.enum(["Nuclear", "Joint"]).optional(),
  familyValues: z.enum(["Traditional", "Moderate", "Liberal"]).optional(),
  fatherOccupation: z.string().trim().max(120).nullable().optional(),
  motherOccupation: z.string().trim().max(120).nullable().optional(),
  birthTimeStatus: profileFields.birthTimeStatus.optional(),
  birthTime: profileFields.birthTime.optional(),
  birthTimeBand: profileFields.birthTimeBand.optional(),
  birthPlace: z.string().trim().max(100).nullable().optional(),
  birthPlaceId: profileFields.birthPlaceId.optional(),
  birthPlaceCountry: profileFields.birthPlaceCountry.optional(),
  gotra: z.string().trim().max(60).nullable().optional(),
  shareHoroscope: z.boolean().optional(),
  siblingsCount: z.number().int().min(0).max(20).optional(),
  diet: z.enum(["Vegetarian", "Non-Vegetarian", "Eggetarian", "Vegan", "Jain"]).optional(),
  drinking: z.enum(["No", "Occasionally", "Yes"]).optional(),
  smoking: z.enum(["No", "Occasionally", "Yes"]).optional(),
  about: z.string().max(5000).optional(),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  contactPhone: z.string().trim().max(24).nullable().optional(),
  contactEmail: z.string().email().max(254).nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
  verificationStatus: z.enum(["PENDING", "VERIFIED", "FLAGGED"]).optional(),
  profileStatus: z.enum(["ACTIVE", "HIDDEN", "SUSPENDED"]).optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide at least one profile field to update.");

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const candidate = await prisma.candidateProfile.findUnique({
    where: { id: (await context.params).id },
    select: {
      id: true,
      profileCode: true,
      fullName: true,
      managedByLabel: true,
      managedByBureauId: true,
      gender: true,
      dateOfBirth: true,
      heightCm: true,
      maritalStatus: true,
      religion: true,
      community: true,
      motherTongue: true,
      city: true,
      state: true,
      country: true,
      education: true,
      college: true,
      profession: true,
      company: true,
      annualIncomeLakhs: true,
      familyType: true,
      familyValues: true,
      fatherOccupation: true,
      motherOccupation: true,
      children: true,
      birthTimeStatus: true,
      birthTime: true,
      birthTimeBand: true,
      birthPlace: true,
      birthLat: true,
      birthLng: true,
      birthTz: true,
      manglik: true,
      gotra: true,
      rashi: true,
      nakshatra: true,
      shareHoroscope: true,
      siblingsCount: true,
      diet: true,
      drinking: true,
      smoking: true,
      about: true,
      hobbies: true,
      contactPhone: true,
      contactEmail: true,
      visibleToBureaus: true,
      blurPhotos: true,
      hideContactInfo: true,
      verificationStatus: true,
      profileStatus: true,
    },
  });
  if (!candidate) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  const owner = await prisma.candidateProfile.findUnique({ where: { id: candidate.id }, select: { userId: true, user: { select: { fullName: true, email: true } } } });
  // What the review reads: the profile as a member gets it before a match, through the same sanitizer.
  const own = await prisma.candidateProfile.findUniqueOrThrow({ where: { id: candidate.id }, select: PROFILE_SELECT });
  const { user: account, ...profile } = own;
  return NextResponse.json({
    review: {
      asMembers: {
        ...sanitizeCandidateForViewer(profile, { viewerRole: "USER", hasMutualMatch: false }),
        managedByBureau: own.managedByBureau,
        contactPerson: contactPersonFor(own, account?.fullName, { matched: false, privileged: false }),
        age: calcAge(own.dateOfBirth),
        matchScore: 0,
        criteria: [],
        shortlisted: false,
        interest: null,
        guna: null,
      },
      account: owner?.user ?? null,
      bureau: own.managedByBureau?.businessName ?? null,
      reports: await prisma.report.count({ where: { reportedCandidateId: candidate.id } }),
    },
    candidate: { isMember: Boolean(owner?.userId), ...withoutCoordinates(candidate), hobbies: safeJsonArray(candidate.hobbies) },
    horoscope: await horoscopeView(candidate),
  });
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = schema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, issue?.message || "Check the highlighted details.", undefined, { field: String(issue?.path[0] ?? "") || undefined });
  }

  const existing = await prisma.candidateProfile.findUnique({
    where: { id: (await context.params).id },
  });
  if (!existing) return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  if (parsed.data.dateOfBirth || parsed.data.gender) {
    const problem = ageProblem(parsed.data.dateOfBirth ?? existing.dateOfBirth, parsed.data.gender ?? existing.gender);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  const loosened = refuseLoosening(existing, parsed.data);
  if (loosened) return fail(403, loosened);

  const { hobbies, birthPlaceId, birthPlaceCountry, cityId, ...profileData } = parsed.data;
  if (profileData.contactPhone) {
    const phone = normalisePhone(profileData.contactPhone);
    if (!phone) return fail(400, PHONE_MESSAGE, undefined, { field: "contactPhone" });
    profileData.contactPhone = phone;
  }
  const location = locationChanges(existing, { cityId, city: profileData.city, state: profileData.state, country: profileData.country });
  if (!location.ok) return fail(400, location.field === "state" ? "Enter a state." : "Enter a city.", undefined, { field: location.field });
  Object.assign(profileData, location.data, savedCleanUps(existing, profileData));
  const birth = await horoscopeChanges(existing.id, { ...profileData, birthPlaceId, birthPlaceCountry });
  if (!birth.ok) return NextResponse.json({ error: birth.message, field: birth.field }, { status: 400 });
  const updateData = {
    ...profileData,
    ...(hobbies !== undefined ? { hobbies: JSON.stringify(hobbies) } : {}),
    ...birth.data,
  };
  // An administrator cannot take a required answer off a profile that is shown either.
  if (existing.onboardedAt) {
    const next = { ...existing, ...updateData };
    const lost = lostRequirement(existing, next);
    if (lost) {
      const item = LIVE_REQUIREMENTS.find((entry) => entry.key === lost)!;
      return fail(400, item.message(next), undefined, { field: lost, step: item.step });
    }
  }

  try {
    const candidate = await prisma.$transaction(async (tx) => {
      const completed = await tx.candidateProfile.update({
        where: { id: existing.id },
        data: updateData,
      });
      // A relative's account keeps its own holder's name.
      const renamed = parsed.data.fullName !== undefined || (parsed.data.managedByLabel === "Self" && existing.managedByLabel !== "Self");
      if (existing.userId && renamed && completed.managedByLabel === "Self") {
        await tx.user.update({
          where: { id: existing.userId },
          data: { fullName: completed.fullName },
        });
      }
      return completed;
    });

    await refreshCompletionScore(candidate.id);
    const { completionScore } = await prisma.candidateProfile.findUniqueOrThrow({ where: { id: candidate.id }, select: { completionScore: true } });

    await logAudit({
      actorUserId: user.id,
      actorRole: "ADMIN",
      action: Object.keys(parsed.data).every((key) =>
        key === "verificationStatus" || key === "profileStatus"
      ) ? "CANDIDATE_MODERATED" : "CANDIDATE_PROFILE_UPDATED",
      entityType: "CandidateProfile",
      entityId: candidate.id,
      summary: `Admin updated ${candidate.fullName} (${candidate.profileCode}): ${Object.keys(parsed.data).join(", ")}.`,
    });

    return NextResponse.json({ candidate: withoutCoordinates({ ...candidate, completionScore }), horoscope: birth.result });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Profile or linked account no longer exists." }, { status: 404 });
    }
    console.error("Admin profile update failed:", error);
    return NextResponse.json({ error: "Could not update the profile." }, { status: 500 });
  }
}
