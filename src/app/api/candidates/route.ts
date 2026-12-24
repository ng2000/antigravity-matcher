import { plainError } from "@/lib/field-errors";
import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import type { Prisma } from "@prisma/client";
import { BIRTH_STATUSES } from "@/lib/birth";
import { CARD_SELECT } from "@/lib/candidate-select";
import { ownContact, withBureauContact } from "@/lib/client-contact";
import { locationChanges, stateOfCity } from "@/lib/places";
import { normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import {
  communityRule, LIVE_REQUIREMENTS, lostRequirement, missingForLive, savedCleanUps, unconfirmedDefaults, withoutUnconfirmedDefaults,
  type UnconfirmedKey,
} from "@/lib/profile-tiers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gunaBetween, horoscopeChanges } from "@/lib/horoscope-fill";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { calcAge, computeCompletionScore, createMatchScorer } from "@/lib/matching";
import { contactPersonFor, sanitizeCandidateForViewer, withoutCoordinates } from "@/lib/privacy";
import { AVATAR_TONES, citiesMatching, PREFER_NOT_TO_SAY } from "@/lib/constants";
import { refreshCompletionScore } from "@/lib/completion";
import { rateLimit } from "@/lib/rate-limit";
import { activeInterest } from "@/lib/interest-rules";
import { ageProblem, dateSchema, newProfileCode, profileFields, reviewChanges, reviewNotice, storedBlanks } from "@/lib/profile-rules";
import { notBlockedWith, notBlockedWithBureau, ownClient, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";
const PAGE_SIZE = 24;
const SCORING_LIMIT = 3000;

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
  const scope = searchParams.get("scope") || "all"; // all | my-clients | shortlist | viewers
  const page = positiveInt(searchParams.get("page"), 10_000) || 1;
  const me = user.role === "USER" ? user.candidate : null;
  const bureau = user.role === "BUREAU" ? user.bureau : null;

  if (user.role === "USER" && !me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Who looked at the member's profile: only the member can ask.
  if (scope === "viewers" && !me) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  // Guna milan for a chosen client is only for the bureau that manages that client.
  const forClientId = searchParams.get("forClientId");
  const forClient = forClientId && bureau ? await ownClient(bureau.id, forClientId) : null;
  if (forClientId !== null && !forClient) return fail(404, "Client not found.");
  if (user.role === "BUREAU" && bureau?.approvalStatus !== "APPROVED" && scope !== "my-clients") {
    return NextResponse.json({
      candidates: [],
      totalCandidates: 0,
      nextPage: null,
      nextOffset: null,
      bureauPending: true,
      message: "Your bureau is waiting to be approved. The directory opens after that.",
    });
  }

  if (q) {
    const limited = await rateLimit(`search:${user.id}`, 90, 600, "You are searching very quickly. Try again in a few minutes.");
    if (limited) return limited;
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
    } else if (scope === "viewers") {
      // Everyone the count on Interests includes: no age range, earlier answers or must-haves.
      and.push({ viewsMade: { some: { viewedId: me.id, viewedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } } });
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
    and.push({ OR: [{ managedByBureauId: bureau.id }, { AND: [{ visibleToBureaus: true }, notBlockedWithBureau(bureau.id)] }] });
    if (scope === "shortlist") and.push({ shortlistedBy: { some: { bureauId: bureau.id } } });
    // The directory is for finding other people, unless asked to show the bureau's own too.
    else if (searchParams.get("includeMine") !== "1") and.push({ OR: [{ managedByBureauId: null }, { managedByBureauId: { not: bureau.id } }] });
  }

  for (const key of ["gender", "religion", "community", "maritalStatus", "diet", "motherTongue", "education"] as const) {
    // Withholding an answer is not something others can search for.
    if (text(key) && !(key === "community" && user.role !== "ADMIN" && text(key) === PREFER_NOT_TO_SAY)) and.push({ [key]: text(key) });
  }
  if (text("city")) {
    // A metro area takes in its towns, and only people living in India count as living there.
    and.push({
      country: { equals: "India", mode: "insensitive" },
      OR: citiesMatching(text("city")).map((city) => ({ city: { equals: city, mode: "insensitive" as const } })),
    });
  }
  if (text("manglik")) {
    and.push({ manglik: text("manglik") });
    // Filtering must not find what the profile does not show: the same test as sharesHoroscope().
    if (user.role !== "ADMIN") {
      const shared: Prisma.CandidateProfileWhereInput = {
        shareHoroscope: true,
        birthTimeStatus: { in: BIRTH_STATUSES.filter((status) => status !== "NOT_USED") },
      };
      and.push(bureau ? { OR: [shared, { managedByBureauId: bureau.id }] } : shared);
    }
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
        user.role === "ADMIN" ? { community: contains } : { AND: [{ community: contains }, { community: { not: PREFER_NOT_TO_SAY } }] },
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
      state: true,
      country: true,
      education: true,
      diet: true,
      annualIncomeLakhs: true,
      userId: true,
      onboardedAt: true,
      detailsConfirmedAt: true,
      familyType: true,
      familyValues: true,
      siblingsCount: true,
      drinking: true,
      smoking: true,
      completionScore: true,
      profileStatus: true,
      _count: { select: { photos: true } },
      ...(me ? { interestsSent: { where: { toCandidateId: me.id, status: "PENDING" }, select: { id: true } } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: SCORING_LIMIT,
  });

  // A filter must not match a default that nobody chose and that the profile does not show.
  const filtered: UnconfirmedKey[] = [
    ...(text("diet") ? (["diet"] as const) : []),
    ...(text("maritalStatus") ? (["maritalStatus"] as const) : []),
    ...(minHeight || maxHeight ? (["heightCm"] as const) : []),
  ];
  const listed =
    user.role === "ADMIN" || filtered.length === 0
      ? slim
      : slim.filter((c) => !unconfirmedDefaults(c).some((key) => filtered.includes(key)));

  const score = createMatchScorer(preference, { stateOf: stateOfCity });
  let ranked = listed.map((c) => ({
    id: c.id,
    match: score(withoutUnconfirmedDefaults(c)),
    likesMe: ((c as { interestsSent?: unknown[] }).interestsSent?.length ?? 0) > 0,
    hasPhoto: c._count.photos > 0,
    completion: c.completionScore,
  }));
  if (me && scope === "all" && !q) ranked = ranked.filter((r) => r.match.passedMustHaves || r.likesMe);
  // Equal scores: a photo first, then the fuller profile, then the newest (the order they were read in).
  if (scope !== "shortlist" && (preference || scope !== "my-clients") && searchParams.get("sort") !== "newest") {
    ranked.sort(
      (a, b) =>
        Number(b.likesMe) - Number(a.likesMe) ||
        b.match.score - a.match.score ||
        Number(b.hasPhoto) - Number(a.hasPhoto) ||
        b.completion - a.completion
    );
  }

  // The member app pages by position: the number of unanswered profiles (or search results) it holds.
  const offset = searchParams.get("offset");
  const start = offset === null ? (page - 1) * PAGE_SIZE : positiveInt(offset, SCORING_LIMIT);
  const visible = scope === "my-clients" ? ranked : ranked.slice(start, start + PAGE_SIZE);
  const hasMore = scope !== "my-clients" && start + PAGE_SIZE < ranked.length;
  const ids = visible.map((r) => r.id);

  const statusById = new Map(slim.map((c) => [c.id, c.profileStatus]));
  const [cards, interests, shortlists, notes, introduced] = await Promise.all([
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
          select: { candidateId: true, pipelineStage: true, note: true, forClientId: true },
        })
      : [],
    // What already stands between the listed people and this bureau's clients.
    bureau && scope !== "my-clients"
      ? prisma.interest.findMany({
          where: {
            status: { not: "WITHDRAWN" },
            OR: [
              { fromCandidate: { is: { managedByBureauId: bureau.id, userId: null } }, toCandidateId: { in: ids } },
              { toCandidate: { is: { managedByBureauId: bureau.id, userId: null } }, fromCandidateId: { in: ids } },
            ],
          },
          select: {
            status: true,
            fromCandidateId: true,
            toCandidateId: true,
            fromCandidate: { select: { id: true, fullName: true, managedByBureauId: true } },
            toCandidate: { select: { id: true, fullName: true } },
          },
          orderBy: { updatedAt: "desc" },
        })
      : [],
  ]);

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const saved = new Set(shortlists.map((s) => s.targetCandidateId));
  const noteById = new Map(notes.map(({ candidateId, ...note }) => [candidateId, note]));
  /** The interests between one listed person and this bureau's clients. */
  const introductionsOf = (id: string) =>
    introduced.flatMap((i) => {
      if (i.fromCandidateId !== id && i.toCandidateId !== id) return [];
      const fromClient = i.toCandidateId === id && i.fromCandidate.managedByBureauId === bureau!.id;
      const client = fromClient ? i.fromCandidate : i.toCandidate;
      return [{ clientId: client.id, clientName: client.fullName, status: i.status, sent: fromClient }];
    });

  const candidates = visible.flatMap(({ id, match }) => {
    const card = cardById.get(id);
    if (!card) return [];
    const interest = activeInterest(
      interests.filter((i) => i.fromCandidateId === id || i.toCandidateId === id)
    );
    const { user: account, ...row } = withBureauContact(card);
    const matched = interest?.status === "ACCEPTED";
    const safe = sanitizeCandidateForViewer(row, {
      viewerRole: user.role,
      viewerCandidateId: me?.id,
      viewerBureauId: bureau?.id,
      hasMutualMatch: matched,
    });
    return [
      {
        ...safe,
        contactPerson: contactPersonFor(card, account?.fullName, {
          matched,
          privileged: user.role === "ADMIN" || Boolean(bureau && card.managedByBureauId === bureau.id),
        }),
        age: calcAge(card.dateOfBirth),
        matchScore: match.score,
        matchReasons: match.reasons,
        criteria: match.criteria,
        shortlisted: saved.has(id),
        guna: me ? gunaBetween(me, card) : forClient ? gunaBetween(forClient, card) : null,
        ...(bureau ? { introductions: introductionsOf(id) } : {}),
        ...(bureau && card.managedByBureauId === bureau.id ? { profileStatus: statusById.get(id) } : {}),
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
    nextOffset: hasMore ? start + visible.length : null,
    totalCandidates: ranked.length,
    bureauPending: false,
  });
}

/**
 * Only the types are checked here. Which answers a client needs is the tier list's to say
 * (missingForLive), the same list a member goes live by. Everything else is stored blank.
 */
const createClientSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name.").max(100),
  gender: z.enum(["Male", "Female"], { error: "Select bride or groom." }),
  dateOfBirth: dateSchema,
  heightCm: profileFields.heightCm.optional(),
  maritalStatus: profileFields.maritalStatus.optional(),
  religion: z.string().trim().max(80).default(""),
  community: z.string().trim().max(100).default(""),
  motherTongue: z.string().trim().max(80).default(""),
  children: profileFields.children.optional(),
  city: z.string().trim().max(100).default(""),
  cityId: profileFields.cityId.optional(),
  /** Asked in India only: the location rules below refuse an Indian town without one. */
  state: z.string().trim().max(100).default(""),
  country: z.string().trim().min(1).max(100).default("India"),
  education: z.string().trim().max(120).default(""),
  college: z.string().trim().max(160).nullable().optional(),
  profession: z.string().trim().max(120).default(""),
  company: z.string().trim().max(160).nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(100000).default(0),
  familyType: profileFields.familyType.optional(),
  familyValues: profileFields.familyValues.optional(),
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
  siblingsCount: profileFields.siblingsCount.optional(),
  diet: profileFields.diet.optional(),
  drinking: profileFields.drinking.optional(),
  smoking: profileFields.smoking.optional(),
  about: z.string().trim().max(1500).default(""),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  contactPhone: z.string().trim().max(24).nullable().optional(),
  contactEmail: z.string().trim().email("Enter a valid contact email.").max(254).nullable().optional(),
  visibleToBureaus: z.boolean().default(false),
  blurPhotos: z.boolean().default(false),
  hideContactInfo: z.boolean().default(true),
});

const updateManagedClientSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
  heightCm: z.number().int().min(120).max(220).optional(),
  maritalStatus: z.string().max(40).optional(),
  children: profileFields.children.optional(),
  religion: z.string().max(80).optional(),
  community: profileFields.community.optional(),
  motherTongue: z.string().max(80).optional(),
  city: z.string().max(100).optional(),
  cityId: profileFields.cityId.optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  education: z.string().max(120).optional(),
  college: z.string().max(160).nullable().optional(),
  profession: z.string().max(120).optional(),
  company: z.string().max(160).nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(100000).optional(),
  familyType: profileFields.familyType.optional(),
  familyValues: profileFields.familyValues.optional(),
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
  siblingsCount: profileFields.siblingsCount.optional(),
  diet: z.string().max(40).optional(),
  drinking: profileFields.drinking.optional(),
  smoking: profileFields.smoking.optional(),
  about: z.string().max(5000).optional(),
  hobbies: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  contactPhone: z.string().max(24).nullable().optional(),
  contactEmail: z.string().email().max(254).nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
  /** "Pause" on the client row. A restriction by Sutra is not the bureau's to lift. */
  profileStatus: z.enum(["ACTIVE", "HIDDEN"]).optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide at least one profile field to update.");

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can add offline client profiles." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = createClientSchema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, issue?.message || "Check the highlighted details.", undefined, { field: String(issue?.path[0] ?? "") || undefined });
  }

  const problem = ageProblem(parsed.data.dateOfBirth, parsed.data.gender);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const d = {
    ...parsed.data,
    heightCm: parsed.data.heightCm ?? 0,
    maritalStatus: parsed.data.maritalStatus ?? "",
    diet: parsed.data.diet ?? "",
    familyType: parsed.data.familyType ?? "",
    familyValues: parsed.data.familyValues ?? "",
    siblingsCount: parsed.data.siblingsCount ?? -1,
    drinking: parsed.data.drinking ?? "",
    smoking: parsed.data.smoking ?? "",
  };
  const missing = missingForLive({ ...d, hobbies: undefined })[0];
  if (missing) return fail(400, missing.message, undefined, { field: missing.key, step: missing.step });
  const location = locationChanges({ city: "", state: "", country: "India" }, { cityId: d.cityId, city: d.city, state: d.state, country: d.country });
  if (!location.ok) return fail(400, "Enter a state.", undefined, { field: location.field });
  Object.assign(d, location.data);
  if (d.contactPhone) {
    const phone = normalisePhone(d.contactPhone);
    if (!phone) return fail(400, PHONE_MESSAGE, undefined, { field: "contactPhone" });
    d.contactPhone = phone;
  }
  d.community = communityRule(d.religion) === "hidden" ? "" : d.community;
  d.children = d.maritalStatus === "Never Married" ? null : d.children ?? null;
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

  const limited = await rateLimit(`client-create:${user.id}`, 30, 86400);
  if (limited) return limited;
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
      children: d.children,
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
      // Only a number or email typed for this client is stored; otherwise the bureau's applies.
      ...ownContact(d, user.bureau),
      // The "reviewed" badge is only ever given by an administrator.
      verificationStatus: "PENDING",
      profileStatus: "ACTIVE",
      onboardedAt: new Date(),
      detailsConfirmedAt: new Date(),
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
  const parsed = updateManagedClientSchema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, issue?.message || "Check the highlighted details.", undefined, { field: String(issue?.path[0] ?? "") || undefined });
  }

  const existing = await prisma.candidateProfile.findFirst({
    where: {
      id: clientId,
      managedByBureauId: user.bureau.id,
      userId: null,
    },
  });
  if (!existing) return NextResponse.json({ error: "Client profile not found." }, { status: 404 });

  const problem = ageProblem(parsed.data.dateOfBirth ?? existing.dateOfBirth, parsed.data.gender ?? existing.gender);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  if (parsed.data.profileStatus && existing.profileStatus === "SUSPENDED") {
    return fail(403, "Sutra has restricted this profile. Contact Sutra.");
  }
  const { hobbies, birthPlaceId, birthPlaceCountry, cityId, ...sent } = parsed.data;
  const profileData = storedBlanks(sent);
  if (profileData.contactPhone) {
    const phone = normalisePhone(profileData.contactPhone);
    if (!phone) return fail(400, PHONE_MESSAGE, undefined, { field: "contactPhone" });
    profileData.contactPhone = phone;
  }
  const own = ownContact(profileData, user.bureau);
  if (profileData.contactPhone !== undefined) profileData.contactPhone = own.contactPhone;
  if (profileData.contactEmail !== undefined) profileData.contactEmail = own.contactEmail;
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
  // A client who is shown cannot lose a required answer.
  if (existing.onboardedAt) {
    const next = { ...existing, ...updateData };
    const lost = lostRequirement(existing, next);
    if (lost) {
      const item = LIVE_REQUIREMENTS.find((entry) => entry.key === lost)!;
      return fail(400, item.message(next), undefined, { field: lost, step: item.step });
    }
  }

  // The same rule as for members: a changed detail puts a reviewed client back in the queue.
  const changed = existing.verificationStatus === "VERIFIED" ? reviewChanges(existing, profileData) : [];
  const candidate = await prisma.candidateProfile.update({
    where: { id: existing.id },
    data: { ...updateData, ...(changed.length ? { verificationStatus: "PENDING" } : {}) },
  });
  await refreshCompletionScore(candidate.id);
  const { completionScore } = await prisma.candidateProfile.findUniqueOrThrow({ where: { id: candidate.id }, select: { completionScore: true } });

  await logAudit({
    actorUserId: user.id,
    actorRole: "BUREAU",
    action: "CLIENT_PROFILE_UPDATED",
    entityType: "CandidateProfile",
    entityId: candidate.id,
    summary: `${user.bureau.businessName} updated client profile ${candidate.fullName} (${candidate.profileCode}): ${Object.keys(parsed.data).join(", ")}.`,
  });

  return NextResponse.json({
    candidate: withoutCoordinates({ ...candidate, completionScore }),
    horoscope: birth.result,
    ...(changed.length ? { notice: reviewNotice(changed) } : {}),
  });
}
