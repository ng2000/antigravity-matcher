import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gunaBetween, horoscopeChanges } from "@/lib/horoscope-fill";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { calcAge, computeCompletionScore, createMatchScorer } from "@/lib/matching";
import { sanitizeCandidateForViewer, withoutCoordinates } from "@/lib/privacy";
import { AVATAR_TONES } from "@/lib/constants";
import { activeInterest } from "@/lib/interest-rules";
import { ageProblem, dateSchema, newProfileCode, profileFields } from "@/lib/profile-rules";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";
const PAGE_SIZE = 24;
const SCORING_LIMIT = 3000;

const CARD_SELECT = {
  id: true,
  profileCode: true,
  fullName: true,
  lastActiveAt: true,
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
  birthTime: true,
  birthPlace: true,
  manglik: true,
  gotra: true,
  rashi: true,
  nakshatra: true,
  shareHoroscope: true,
  birthTimeStatus: true,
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
  managedByBureau: { select: { id: true, businessName: true, city: true, approvalStatus: true } },
  photos: {
    select: { id: true, sortOrder: true, isPrimary: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.CandidateProfileSelect;

/** ISO date a person must be born on or before to be at least `years` old today. */
function bornOnOrBefore(years: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

function positiveInt(value: string | null, max: number): number {
  const n = Number.parseInt(value || "", 10);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, max) : 0;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const text = (key: string) => {
    const value = (searchParams.get(key) || "").trim().slice(0, 100);
    return value === "Any" ? "" : value;
  };
  const q = text("q");
  const scope = searchParams.get("scope") || "all"; // all | my-clients | shortlist
  const page = positiveInt(searchParams.get("page"), 10_000) || 1;
  const me = user.role === "USER" ? user.candidate : null;
  const bureau = user.role === "BUREAU" ? user.bureau : null;

  if (user.role === "USER" && !me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role === "BUREAU" && bureau?.approvalStatus !== "APPROVED" && scope !== "my-clients") {
    return NextResponse.json({
      candidates: [],
      totalCandidates: 0,
      nextPage: null,
      bureauPending: true,
      message: "Your bureau account is awaiting admin verification before directory access is enabled.",
    });
  }

  const and: Prisma.CandidateProfileWhereInput[] = [];
  let minAge = positiveInt(searchParams.get("minAge"), 100);
  let maxAge = positiveInt(searchParams.get("maxAge"), 100);

  if (scope === "my-clients") {
    if (!bureau) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    and.push({ managedByBureauId: bureau.id });
  } else {
    and.push(PUBLIC_PROFILE);
  }

  if (me) {
    and.push({ id: { not: me.id } }, notBlockedWith(me.id));
    if (scope === "shortlist") {
      and.push({ shortlistedBy: { some: { ownerCandidateId: me.id } } });
    } else {
      const wanted = me.preference?.gender;
      if (wanted && wanted !== "Any") and.push({ gender: wanted });
      if (!minAge && !maxAge && me.preference) {
        minAge = me.preference.minAge;
        maxAge = me.preference.maxAge;
      }
      // Browsing hides people already dealt with; an explicit search still finds them.
      if (!q) {
        and.push({
          passesReceived: { none: { ownerId: me.id } },
          interestsReceived: { none: { fromCandidateId: me.id, status: { in: ["PENDING", "ACCEPTED", "DECLINED"] } } },
          interestsSent: { none: { toCandidateId: me.id, status: { in: ["ACCEPTED", "DECLINED"] } } },
        });
      }
    }
  }

  if (bureau && scope !== "my-clients") {
    and.push({ OR: [{ visibleToBureaus: true }, { managedByBureauId: bureau.id }] });
    if (scope === "shortlist") and.push({ shortlistedBy: { some: { bureauId: bureau.id } } });
  }

  for (const key of ["gender", "religion", "community", "city", "maritalStatus", "diet", "motherTongue", "education", "manglik"] as const) {
    if (text(key)) and.push({ [key]: text(key) });
  }
  if (searchParams.get("verified") === "1") and.push({ verificationStatus: "VERIFIED" });
  if (searchParams.get("withPhoto") === "1") and.push({ photos: { some: {} } });
  if (minAge) and.push({ dateOfBirth: { lte: bornOnOrBefore(minAge) } });
  if (maxAge) and.push({ dateOfBirth: { gt: bornOnOrBefore(maxAge + 1) } });
  const minHeight = positiveInt(searchParams.get("minHeight"), 250);
  const maxHeight = positiveInt(searchParams.get("maxHeight"), 250);
  if (minHeight) and.push({ heightCm: { gte: minHeight } });
  if (maxHeight) and.push({ heightCm: { lte: maxHeight } });
  if (searchParams.get("active") === "1") and.push({ lastActiveAt: { gte: new Date(Date.now() - 7 * 86_400_000) } });
  if (searchParams.get("viewedMe") === "1" && me) and.push({ viewsMade: { some: { viewedId: me.id, viewedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } } });
  const minIncome = positiveInt(searchParams.get("minIncome"), 100_000);
  if (minIncome) and.push({ annualIncomeLakhs: { gte: minIncome } });
  if (q) {
    const contains = { contains: q, mode: "insensitive" as const };
    and.push({
      OR: [
        { fullName: contains },
        { profileCode: contains },
        { city: contains },
        { community: contains },
        { religion: contains },
        { profession: contains },
        { education: contains },
        { company: contains },
      ],
    });
  }

  const presetId = searchParams.get("presetId");
  const preference = me
    ? me.preference
    : bureau && presetId
      ? await prisma.partnerPreference.findFirst({ where: { id: presetId, bureauId: bureau.id } })
      : null;

  // Rank on a slim projection first, then load full cards for the requested page only.
  const slim = await prisma.candidateProfile.findMany({
    where: { AND: and },
    select: {
      id: true,
      gender: true,
      dateOfBirth: true,
      heightCm: true,
      maritalStatus: true,
      religion: true,
      community: true,
      city: true,
      education: true,
      diet: true,
      annualIncomeLakhs: true,
      ...(me ? { interestsSent: { where: { toCandidateId: me.id, status: "PENDING" }, select: { id: true } } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: SCORING_LIMIT,
  });

  const score = createMatchScorer(preference);
  let ranked = slim.map((c) => ({
    id: c.id,
    match: score(c),
    likesMe: ((c as { interestsSent?: unknown[] }).interestsSent?.length ?? 0) > 0,
  }));
  if (me && scope === "all" && !q) ranked = ranked.filter((r) => r.match.passedMustHaves || r.likesMe);
  if (preference && scope !== "shortlist" && searchParams.get("sort") !== "newest") {
    ranked.sort((a, b) => Number(b.likesMe) - Number(a.likesMe) || b.match.score - a.match.score);
  }

  const start = (page - 1) * PAGE_SIZE;
  const visible = scope === "my-clients" ? ranked : ranked.slice(start, start + PAGE_SIZE);
  const hasMore = scope !== "my-clients" && start + PAGE_SIZE < ranked.length;
  const ids = visible.map((r) => r.id);

  const [cards, interests, shortlists, notes] = await Promise.all([
    prisma.candidateProfile.findMany({ where: { id: { in: ids } }, select: CARD_SELECT }),
    me
      ? prisma.interest.findMany({
          where: {
            OR: [
              { fromCandidateId: me.id, toCandidateId: { in: ids } },
              { toCandidateId: me.id, fromCandidateId: { in: ids } },
            ],
          },
          select: { id: true, status: true, fromCandidateId: true, toCandidateId: true },
        })
      : [],
    me || bureau
      ? prisma.shortlist.findMany({
          where: {
            targetCandidateId: { in: ids },
            ...(me ? { ownerCandidateId: me.id } : { bureauId: bureau!.id }),
          },
          select: { targetCandidateId: true },
        })
      : [],
    bureau
      ? prisma.bureauNote.findMany({
          where: { bureauId: bureau.id, candidateId: { in: ids } },
          select: { candidateId: true, pipelineStage: true, note: true },
        })
      : [],
  ]);

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const saved = new Set(shortlists.map((s) => s.targetCandidateId));
  const noteById = new Map(notes.map((n) => [n.candidateId, { pipelineStage: n.pipelineStage, note: n.note }]));

  const candidates = visible.flatMap(({ id, match }) => {
    const card = cardById.get(id);
    if (!card) return [];
    const interest = activeInterest(
      interests.filter((i) => i.fromCandidateId === id || i.toCandidateId === id)
    );
    const safe = sanitizeCandidateForViewer(card, {
      viewerRole: user.role,
      viewerCandidateId: me?.id,
      viewerBureauId: bureau?.id,
      hasMutualMatch: interest?.status === "ACCEPTED",
    });
    return [
      {
        ...safe,
        age: calcAge(card.dateOfBirth),
        matchScore: match.score,
        matchReasons: match.reasons,
        criteria: match.criteria,
        shortlisted: saved.has(id),
        guna: me ? gunaBetween(me, card) : null,
        interest: interest
          ? { id: interest.id, status: interest.status, direction: interest.fromCandidateId === me?.id ? "sent" : "received" }
          : null,
        bureauNote: noteById.get(id) ?? null,
      },
    ];
  });

  return NextResponse.json({
    candidates,
    hasMore,
    nextPage: hasMore ? page + 1 : null,
    totalCandidates: ranked.length,
    bureauPending: false,
  });
}

const createClientSchema = z.object({
  fullName: z.string().min(2).max(100),
  gender: z.enum(["Male", "Female"]),
  dateOfBirth: dateSchema,
  heightCm: z.number({ error: "Choose a height." }).int().min(120, "Choose a height.").max(220),
  maritalStatus: z.string().trim().min(1, "Choose a marital status.").max(40),
  religion: z.string().trim().min(1, "Choose a religion.").max(80),
  community: z.string().trim().min(1, "Choose a community.").max(100),
  motherTongue: z.string().trim().min(1, "Choose a mother tongue.").max(80),
  city: z.string().trim().min(1, "Enter a city.").max(100),
  state: z.string().trim().min(1, "Enter a state.").max(100),
  country: z.string().trim().min(1).max(100).default("India"),
  education: z.string().trim().min(1, "Choose an education level.").max(120),
  college: z.string().trim().max(160).nullable().optional(),
  profession: z.string().trim().min(1, "Enter a profession.").max(120),
  company: z.string().trim().max(160).nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(100000).default(0),
  familyType: z.string().trim().min(1, "Choose a family type.").max(40),
  familyValues: z.string().trim().min(1, "Choose family values.").max(40),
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
  siblingsCount: z.number().int().min(0).max(20),
  diet: z.string().trim().min(1, "Choose a diet.").max(40),
  drinking: z.enum(["No", "Occasionally", "Yes"], { error: "Choose a drinking habit." }),
  smoking: z.enum(["No", "Occasionally", "Yes"], { error: "Choose a smoking habit." }),
  about: z.string().trim().min(40, "Write at least 40 characters about your client.").max(1500),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  contactPhone: z.string().trim().max(24).nullable().optional(),
  contactEmail: z.string().trim().email("Enter a valid contact email.").max(254).nullable().optional(),
  visibleToBureaus: z.boolean().default(true),
  blurPhotos: z.boolean().default(false),
  hideContactInfo: z.boolean().default(true),
});

const updateManagedClientSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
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
  birthTimeStatus: profileFields.birthTimeStatus.optional(),
  birthTime: profileFields.birthTime.optional(),
  birthTimeBand: profileFields.birthTimeBand.optional(),
  birthPlace: z.string().trim().max(100).nullable().optional(),
  birthPlaceId: profileFields.birthPlaceId.optional(),
  birthPlaceCountry: profileFields.birthPlaceCountry.optional(),
  gotra: z.string().trim().max(60).nullable().optional(),
  shareHoroscope: z.boolean().optional(),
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

  const body = await readJson(req);
  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid client profile details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const problem = ageProblem(d.dateOfBirth, d.gender);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const profileCode = newProfileCode();
  const hobbiesJson = JSON.stringify(d.hobbies);
  const completionScore = computeCompletionScore({
    ...d,
    // A bureau's client: the core details count as done from the start.
    userId: null,
    hobbies: hobbiesJson,
    college: d.college ?? null,
    company: d.company ?? null,
    fatherOccupation: d.fatherOccupation ?? null,
    motherOccupation: d.motherOccupation ?? null,
    contactPhone: d.contactPhone ?? null,
  });

  const birth = await horoscopeChanges(null, d);
  if (!birth.ok) return NextResponse.json({ error: birth.message, field: birth.field }, { status: 400 });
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
      birthTime: d.birthTime || null,
      birthPlace: d.birthPlace || null,
      gotra: d.gotra || null,
      shareHoroscope: d.shareHoroscope ?? false,
      ...birth.data,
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
      // The "reviewed" badge is only ever given by an administrator.
      verificationStatus: "PENDING",
      profileStatus: "ACTIVE",
      onboardedAt: new Date(),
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

  return NextResponse.json({ candidate: withoutCoordinates(candidate), horoscope: birth.result }, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can edit client profiles." }, { status: 403 });
  }

  const body = await readJson(req);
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
    select: { id: true, dateOfBirth: true, gender: true },
  });
  if (!existing) return NextResponse.json({ error: "Client profile not found." }, { status: 404 });

  const problem = ageProblem(parsed.data.dateOfBirth ?? existing.dateOfBirth, parsed.data.gender ?? existing.gender);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { hobbies, birthPlaceId, birthPlaceCountry, ...profileData } = parsed.data;
  const birth = await horoscopeChanges(existing.id, { ...profileData, birthPlaceId, birthPlaceCountry });
  if (!birth.ok) return NextResponse.json({ error: birth.message, field: birth.field }, { status: 400 });
  const updateData = {
    ...profileData,
    ...(hobbies !== undefined ? { hobbies: JSON.stringify(hobbies) } : {}),
    ...birth.data,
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

  return NextResponse.json({ candidate: withoutCoordinates(candidate), horoscope: birth.result });
}
