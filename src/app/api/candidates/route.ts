import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { calcAge, computeCompletionScore, createMatchScorer } from "@/lib/matching";
import { sanitizeCandidateForViewer } from "@/lib/privacy";
import { AVATAR_TONES } from "@/lib/constants";

export const runtime = "nodejs";
const CANDIDATE_PAGE_SIZE = 24;

const pastDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      date <= new Date();
  }, "Enter a valid past date.");

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 100).toLowerCase();
  const gender = searchParams.get("gender") || "";
  const religion = searchParams.get("religion") || "";
  const community = searchParams.get("community") || "";
  const city = searchParams.get("city") || "";
  const maritalStatus = searchParams.get("maritalStatus") || "";
  const diet = searchParams.get("diet") || "";
  const minAge = Number(searchParams.get("minAge") || 0);
  const maxAge = Number(searchParams.get("maxAge") || 0);
  const minIncome = Number(searchParams.get("minIncome") || 0);
  const requestedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, 10000)
    : 1;
  const scope = searchParams.get("scope") || "all"; // all | my-clients | shortlist
  const presetId = searchParams.get("presetId") || "";

  // Determine bureau access
  if (user.role === "BUREAU" && user.bureau?.approvalStatus !== "APPROVED") {
    // Pending bureaus can only see their own clients
    if (scope !== "my-clients") {
      return NextResponse.json({
        candidates: [],
        bureauPending: true,
        message: "Your bureau account is awaiting admin verification before full directory access is enabled.",
      });
    }
  }

  // Query base candidates
  const where: Record<string, unknown> = {
    profileStatus: "ACTIVE",
  };

  if (user.role === "USER" && user.candidate) {
    where.id = { not: user.candidate.id };
    const preferredGender = user.candidate.preference?.gender;
    if (scope !== "shortlist" && preferredGender && preferredGender !== "Any") {
      where.gender = preferredGender;
    }
    if (scope === "shortlist") {
      where.shortlistedBy = { some: { ownerCandidateId: user.candidate.id } };
    }
  }

  if (user.role === "BUREAU" && user.bureau) {
    if (scope === "my-clients") {
      where.managedByBureauId = user.bureau.id;
    } else {
      where.OR = [
        { visibleToBureaus: true },
        { managedByBureauId: user.bureau.id },
      ];
    }
    if (scope === "shortlist") {
      where.shortlistedBy = { some: { bureauId: user.bureau.id } };
    }
  }

  if (gender && gender !== "Any") where.gender = gender;
  if (religion && religion !== "Any") where.religion = religion;
  if (community && community !== "Any") where.community = community;
  if (city && city !== "Any") where.city = city;
  if (maritalStatus && maritalStatus !== "Any") where.maritalStatus = maritalStatus;
  if (diet && diet !== "Any") where.diet = diet;
  if (minIncome > 0) where.annualIncomeLakhs = { gte: minIncome };
  if (q) {
    where.AND = [{
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { profileCode: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { community: { contains: q, mode: "insensitive" } },
        { religion: { contains: q, mode: "insensitive" } },
        { profession: { contains: q, mode: "insensitive" } },
        { education: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
      ],
    }];
  }

  const candidatesPromise = prisma.candidateProfile.findMany({
    where,
    select: {
      id: true,
      profileCode: true,
      fullName: true,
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
      siblingsCount: true,
      diet: true,
      drinking: true,
      smoking: true,
      about: true,
      hobbies: true,
      avatarTone: true,
      blurPhotos: true,
      visibleToBureaus: true,
      verificationStatus: true,
      managedByLabel: true,
      managedByBureauId: true,
      hideContactInfo: true,
      contactPhone: true,
      contactEmail: true,
      managedByBureau: {
        select: { id: true, businessName: true, city: true, approvalStatus: true },
      },
      photos: {
        select: { id: true, sortOrder: true, isPrimary: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const interestsPromise =
    user.role === "USER" && user.candidate
      ? prisma.interest.findMany({
          where: {
            OR: [
              { fromCandidateId: user.candidate.id },
              { toCandidateId: user.candidate.id },
            ],
          },
          select: {
            id: true,
            status: true,
            fromCandidateId: true,
            toCandidateId: true,
          },
        })
      : Promise.resolve([]);
  const shortlistsPromise =
    user.role === "USER" && user.candidate
      ? scope === "shortlist"
        ? Promise.resolve([])
        : prisma.shortlist.findMany({
          where: { ownerCandidateId: user.candidate.id },
          select: { targetCandidateId: true },
        })
      : user.role === "BUREAU" && user.bureau
        ? scope === "shortlist"
          ? Promise.resolve([])
          : prisma.shortlist.findMany({
            where: { bureauId: user.bureau.id },
            select: { targetCandidateId: true },
          })
        : Promise.resolve([]);
  const bureauNotesPromise =
    user.role === "BUREAU" && user.bureau
      ? prisma.bureauNote.findMany({
          where: { bureauId: user.bureau.id },
          select: { candidateId: true, pipelineStage: true, note: true },
        })
      : Promise.resolve([]);
  const preferencePromise =
    user.role === "BUREAU" && user.bureau && presetId
      ? prisma.partnerPreference.findFirst({
          where: { id: presetId, bureauId: user.bureau.id },
        })
      : Promise.resolve(null);

  const [candidates, interests, shortlists, bureauNotes, activePref] = await Promise.all([
    candidatesPromise,
    interestsPromise,
    shortlistsPromise,
    bureauNotesPromise,
    preferencePromise,
  ]);

  const mutualIds = new Set<string>();
  const interestMap = new Map<string, { id: string; status: string; direction: "sent" | "received" }>();
  const shortlistIds = new Set(shortlists.map((s) => s.targetCandidateId));
  const bureauNoteMap = new Map<string, { pipelineStage: string; note: string }>();

  if (user.role === "USER" && user.candidate) {
    for (const interest of interests) {
      const isSent = interest.fromCandidateId === user.candidate.id;
      const otherId = isSent ? interest.toCandidateId : interest.fromCandidateId;
      interestMap.set(otherId, {
        id: interest.id,
        status: interest.status,
        direction: isSent ? "sent" : "received",
      });
      if (interest.status === "ACCEPTED") mutualIds.add(otherId);
    }
  }

  if (user.role === "BUREAU") {
    for (const note of bureauNotes) {
      bureauNoteMap.set(note.candidateId, { pipelineStage: note.pipelineStage, note: note.note });
    }
  }

  const scoreMatch = createMatchScorer(activePref);
  const results = candidates.flatMap((c) => {
    const age = calcAge(c.dateOfBirth);
    const userAgePreference = user.role === "USER" && scope !== "shortlist"
      ? user.candidate?.preference
      : null;
    if (
      userAgePreference &&
      (age < userAgePreference.minAge || age > userAgePreference.maxAge)
    ) {
      return [];
    }
    if (scope === "shortlist" && !shortlistIds.has(c.id)) return [];
    if (minAge > 0 && age < minAge) return [];
    if (maxAge > 0 && age > maxAge) return [];
    if (q) {
      const hay = `${c.fullName} ${c.profileCode} ${c.city} ${c.community} ${c.religion} ${c.profession} ${c.education} ${c.company || ""}`.toLowerCase();
      if (!hay.includes(q)) return [];
    }
    const safe = sanitizeCandidateForViewer(c, {
      viewerRole: user.role,
      viewerCandidateId: user.candidate?.id,
      viewerBureauId: user.bureau?.id,
      hasMutualMatch: mutualIds.has(c.id),
    });

    const match = scoreMatch({ ...c, age });
    return [
    {
        ...safe,
        managedByBureau: c.managedByBureau,
        age,
        matchScore: match.score,
        matchReasons: match.reasons,
        shortlisted: scope === "shortlist" || shortlistIds.has(c.id),
        interest: interestMap.get(c.id) ?? null,
        bureauNote: bureauNoteMap.get(c.id) ?? null,
      },
    ];
  });

  // Sort by matchScore when scoring preference exists (for users or bureau preset matching)
  if (user.role === "USER" || presetId) {
    results.sort((a, b) => b.matchScore - a.matchScore);
  }

  const paginated = scope !== "my-clients";
  const start = (page - 1) * CANDIDATE_PAGE_SIZE;
  const pageCandidates = paginated
    ? results.slice(start, start + CANDIDATE_PAGE_SIZE)
    : results;
  const hasMore = paginated && start + CANDIDATE_PAGE_SIZE < results.length;

  return NextResponse.json({
    candidates: pageCandidates,
    hasMore,
    nextPage: hasMore ? page + 1 : null,
    totalCandidates: results.length,
    bureauPending: false,
  });
}

const createClientSchema = z.object({
  fullName: z.string().min(2).max(100),
  gender: z.enum(["Male", "Female"]),
  dateOfBirth: pastDateSchema,
  heightCm: z.number().int().min(120).max(220).default(168),
  maritalStatus: z.string().default("Never Married"),
  religion: z.string().default("Hindu"),
  community: z.string().default("Punjabi"),
  motherTongue: z.string().default("Hindi"),
  city: z.string().default("Delhi NCR"),
  state: z.string().default("Delhi"),
  country: z.string().default("India"),
  education: z.string().default("B.Tech / B.E."),
  college: z.string().optional(),
  profession: z.string().default("Working Professional"),
  company: z.string().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(500).default(15),
  familyType: z.string().default("Nuclear"),
  familyValues: z.string().default("Moderate"),
  fatherOccupation: z.string().optional(),
  motherOccupation: z.string().optional(),
  siblingsCount: z.number().int().min(0).max(20).default(1),
  diet: z.string().default("Vegetarian"),
  drinking: z.enum(["No", "Occasionally", "Yes"]).default("No"),
  smoking: z.enum(["No", "Occasionally", "Yes"]).default("No"),
  about: z.string().min(10).max(1500),
  hobbies: z.array(z.string()).default([]),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  visibleToBureaus: z.boolean().default(true),
  blurPhotos: z.boolean().default(false),
  hideContactInfo: z.boolean().default(true),
});

const updateManagedClientSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: pastDateSchema.optional(),
  heightCm: z.number().int().min(120).max(220).optional(),
  maritalStatus: z.string().max(40).optional(),
  religion: z.string().max(80).optional(),
  community: z.string().max(100).optional(),
  motherTongue: z.string().max(80).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  education: z.string().max(120).optional(),
  college: z.string().max(160).nullable().optional(),
  profession: z.string().max(120).optional(),
  company: z.string().max(160).nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(100000).optional(),
  familyType: z.string().max(40).optional(),
  familyValues: z.string().max(40).optional(),
  fatherOccupation: z.string().max(120).nullable().optional(),
  motherOccupation: z.string().max(120).nullable().optional(),
  siblingsCount: z.number().int().min(0).max(20).optional(),
  diet: z.string().max(40).optional(),
  drinking: z.enum(["No", "Occasionally", "Yes"]).optional(),
  smoking: z.enum(["No", "Occasionally", "Yes"]).optional(),
  about: z.string().max(5000).optional(),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  contactPhone: z.string().max(24).nullable().optional(),
  contactEmail: z.string().email().max(254).nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide at least one profile field to update.");

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can add offline client profiles." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid client profile details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const count = await prisma.candidateProfile.count();
  const profileCode = `SUT-${1001 + count + Math.floor(Math.random() * 90)}`;
  const hobbiesJson = JSON.stringify(d.hobbies);
  const completionScore = computeCompletionScore({
    ...d,
    hobbies: hobbiesJson,
    college: d.college ?? null,
    company: d.company ?? null,
    fatherOccupation: d.fatherOccupation ?? null,
    motherOccupation: d.motherOccupation ?? null,
    contactPhone: d.contactPhone ?? null,
  });

  const candidate = await prisma.candidateProfile.create({
    data: {
      profileCode,
      managedByBureauId: user.bureau.id,
      managedByLabel: "Bureau",
      fullName: d.fullName.trim(),
      gender: d.gender,
      dateOfBirth: d.dateOfBirth,
      heightCm: d.heightCm,
      maritalStatus: d.maritalStatus,
      religion: d.religion,
      community: d.community,
      motherTongue: d.motherTongue,
      city: d.city,
      state: d.state,
      country: d.country,
      education: d.education,
      college: d.college || null,
      profession: d.profession,
      company: d.company || null,
      annualIncomeLakhs: d.annualIncomeLakhs,
      familyType: d.familyType,
      familyValues: d.familyValues,
      fatherOccupation: d.fatherOccupation || null,
      motherOccupation: d.motherOccupation || null,
      siblingsCount: d.siblingsCount,
      diet: d.diet,
      drinking: d.drinking,
      smoking: d.smoking,
      about: d.about,
      hobbies: hobbiesJson,
      avatarTone: AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)],
      visibleToBureaus: d.visibleToBureaus,
      blurPhotos: d.blurPhotos,
      hideContactInfo: d.hideContactInfo,
      contactPhone: d.contactPhone || user.bureau.contactPhone,
      contactEmail: d.contactEmail || user.bureau.contactEmail,
      verificationStatus: user.bureau.approvalStatus === "APPROVED" ? "VERIFIED" : "PENDING",
      profileStatus: "ACTIVE",
      completionScore,
    },
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "BUREAU",
    action: "CLIENT_PROFILE_CREATED",
    entityType: "CandidateProfile",
    entityId: candidate.id,
    summary: `${user.bureau.businessName} added offline client profile ${candidate.fullName} (${candidate.profileCode}).`,
  });

  return NextResponse.json({ candidate }, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can edit client profiles." }, { status: 403 });
  }

  const body = await req.json();
  const clientId = typeof body.id === "string" ? body.id : "";
  if (!clientId) return NextResponse.json({ error: "Client profile id is required." }, { status: 400 });
  const parsed = updateManagedClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid client profile details." },
      { status: 400 }
    );
  }

  const existing = await prisma.candidateProfile.findFirst({
    where: {
      id: clientId,
      managedByBureauId: user.bureau.id,
      userId: null,
    },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Client profile not found." }, { status: 404 });

  const { hobbies, ...profileData } = parsed.data;
  const updateData = {
    ...profileData,
    ...(hobbies !== undefined ? { hobbies: JSON.stringify(hobbies) } : {}),
  };

  const candidate = await prisma.$transaction(async (tx) => {
    const updated = await tx.candidateProfile.update({
      where: { id: existing.id },
      data: updateData,
    });
    return tx.candidateProfile.update({
      where: { id: updated.id },
      data: { completionScore: computeCompletionScore(updated) },
    });
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "BUREAU",
    action: "CLIENT_PROFILE_UPDATED",
    entityType: "CandidateProfile",
    entityId: candidate.id,
    summary: `${user.bureau.businessName} updated client profile ${candidate.fullName} (${candidate.profileCode}): ${Object.keys(parsed.data).join(", ")}.`,
  });

  return NextResponse.json({ candidate });
}
