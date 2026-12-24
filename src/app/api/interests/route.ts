import { after, NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { withBureauContact } from "@/lib/client-contact";
import { canTransition, decideSend, strongestInterest } from "@/lib/interest-rules";
import { calcAge } from "@/lib/matching";
import { contactPersonFor } from "@/lib/privacy";
import { alertMember } from "@/lib/push-alert";
import { shownCommunity } from "@/lib/profile-tiers";
import { rateLimit } from "@/lib/rate-limit";
import { isBlockedPair, notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

const OTHER_SELECT = {
  id: true,
  userId: true,
  profileCode: true,
  fullName: true,
  dateOfBirth: true,
  city: true,
  religion: true,
  community: true,
  education: true,
  profession: true,
  avatarTone: true,
  blurPhotos: true,
  managedByLabel: true,
  user: { select: { fullName: true } },
  contactPhone: true,
  contactEmail: true,
  managedByBureau: { select: { businessName: true, contactPhone: true, contactEmail: true } },
  photos: {
    select: { id: true, sortOrder: true, isPrimary: true },
    orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
  },
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");

  if (user.role === "USER" && user.candidate) {
    const me = user.candidate.id;
    const visible = { AND: [PUBLIC_PROFILE, notBlockedWith(me)] };
    const rows = await prisma.interest.findMany({
      where: {
        OR: [
          { fromCandidateId: me, toCandidate: { is: visible } },
          { toCandidateId: me, fromCandidate: { is: visible } },
        ],
      },
      include: {
        fromCandidate: { select: OTHER_SELECT },
        toCandidate: { select: OTHER_SELECT },
        initiatedByBureau: { select: { businessName: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    // One entry per person, even if both directions exist.
    const byPerson = new Map<string, typeof rows>();
    for (const row of rows) {
      const other = row.fromCandidateId === me ? row.toCandidateId : row.fromCandidateId;
      byPerson.set(other, [...(byPerson.get(other) ?? []), row]);
    }

    const interests = Array.from(byPerson.values()).map((pair) => {
      const i = strongestInterest(pair)!;
      const sent = i.fromCandidateId === me;
      const other = sent ? i.toCandidate : i.fromCandidate;
      const accepted = i.status === "ACCEPTED";
      const contact = withBureauContact(other);
      return {
        id: i.id,
        status: i.status,
        note: i.note,
        direction: sent ? "sent" : "received",
        initiatedByBureau: i.initiatedByBureau?.businessName ?? null,
        updatedAt: i.updatedAt,
        otherCandidate: {
          id: other.id,
          profileCode: other.profileCode,
          fullName: other.fullName,
          age: calcAge(other.dateOfBirth),
          city: other.city,
          religion: other.religion,
          community: shownCommunity(other.community),
          education: other.education,
          profession: other.profession,
          avatarTone: other.avatarTone,
          blurPhotos: other.blurPhotos,
          photos: other.photos,
          managedByLabel: other.managedByLabel,
          managedByBureau: other.managedByBureau?.businessName ?? null,
          canChat: other.userId !== null,
          contactPhone: accepted ? contact.contactPhone : null,
          contactEmail: accepted ? contact.contactEmail : null,
          contactPerson: contactPersonFor(other, other.user?.fullName, { matched: accepted, privileged: false }),
        },
      };
    });
    return NextResponse.json({ interests });
  }

  if (user.role === "BUREAU" && user.bureau) {
    const person = {
      select: {
        id: true, profileCode: true, fullName: true, city: true, contactPhone: true, contactEmail: true,
        managedByBureauId: true, managedByLabel: true, user: { select: { fullName: true } },
        userId: true, visibleToBureaus: true, dateOfBirth: true, profession: true, education: true, religion: true,
        community: true, avatarTone: true, blurPhotos: true, photos: OTHER_SELECT.photos,
        managedByBureau: { select: { contactPhone: true, contactEmail: true } },
      },
    };
    const own = user.bureau.id;
    const approved = user.bureau.approvalStatus === "APPROVED";
    // The other person follows the same visibility rule as on a member's list.
    const listed = { is: { OR: [{ managedByBureauId: own }, PUBLIC_PROFILE] } };
    const [interests, received] = await Promise.all([
      prisma.interest.findMany({
        where: { initiatedByBureauId: own, fromCandidate: listed, toCandidate: listed },
        include: { fromCandidate: person, toCandidate: person },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
      // Offline clients have no login, so their bureau answers on their behalf.
      prisma.interest.findMany({
        where: {
          toCandidate: { is: { managedByBureauId: user.bureau.id, userId: null } },
          fromCandidate: listed,
          status: { not: "WITHDRAWN" },
        },
        include: { fromCandidate: person, toCandidate: person },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
    ]);
    const ids = [...interests, ...received].flatMap((row) => [row.fromCandidateId, row.toCandidateId]);
    const blocks = await prisma.block.findMany({
      where: { blockerId: { in: ids }, blockedId: { in: ids } },
      select: { blockerId: true, blockedId: true },
    });
    const blocked = new Set(blocks.flatMap((b) => [`${b.blockerId} ${b.blockedId}`, `${b.blockedId} ${b.blockerId}`]));
    // Contact details follow the same rule as for members: only after both sides accept.
    type Party = (typeof interests)[number]["fromCandidate"];
    const protect = (rows: typeof interests) =>
      rows.filter((row) => !blocked.has(`${row.fromCandidateId} ${row.toCandidateId}`)).map((row) => {
        const accepted = row.status === "ACCEPTED";
        // The account holder's name never leaves as it is stored: only contactPerson, after a match.
        const hide = (party: Party) => {
          const {
            user: account, managedByLabel, managedByBureauId, userId, visibleToBureaus, dateOfBirth, profession,
            education, religion, community, avatarTone, blurPhotos, photos, managedByBureau, contactPhone,
            contactEmail, ...p
          } = party;
          // A bureau that is not approved sees no one else's contact details.
          const matched = accepted && (approved || managedByBureauId === own);
          const contact = withBureauContact({ userId, contactPhone, contactEmail, managedByBureau });
          // The facts on the card follow the person's own answer on bureau visibility. Someone who
          // said no is a name, a city and a profile ID, as before.
          const open = approved && managedByBureauId !== own && visibleToBureaus;
          return {
            ...p,
            contactPhone: matched ? contact.contactPhone : null,
            contactEmail: matched ? contact.contactEmail : null,
            contactPerson: contactPersonFor({ ...p, managedByLabel }, account?.fullName, { matched, privileged: false }),
            ...(open
              ? { age: calcAge(dateOfBirth), profession, education, religion, community: shownCommunity(community), avatarTone, blurPhotos, photos }
              : {}),
          };
        };
        return { ...row, fromCandidate: hide(row.fromCandidate), toCandidate: hide(row.toCandidate) };
      });
    return NextResponse.json({ interests: protect(interests), received: protect(received) });
  }

  return NextResponse.json({ interests: [] });
}

const HIDDEN_SENDER = "Your profile is hidden. Make it visible in Settings to send interests.";
const RESTRICTED_SENDER = "Sutra has restricted your profile. You can browse but not send interests.";

const sendSchema = z.object({
  toCandidateId: z.string().min(1),
  fromCandidateId: z.string().optional(), // a bureau introducing one of its clients
  note: z.string().trim().max(400).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  const parsed = sendSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Notes can be up to 400 characters.");
  const { toCandidateId, note } = parsed.data;

  let fromId: string;
  let bureauId: string | null = null;
  if (user.role === "BUREAU" && user.bureau) {
    if (user.bureau.approvalStatus !== "APPROVED") {
      return fail(403, "Your bureau must be approved before sending introductions.");
    }
    if (!parsed.data.fromCandidateId) return fail(400, "Select a client profile to introduce.");
    const owned = await prisma.candidateProfile.findFirst({
      where: { id: parsed.data.fromCandidateId, managedByBureauId: user.bureau.id },
      select: { id: true, profileStatus: true },
    });
    if (!owned) return fail(403, "You can only introduce your own managed clients.");
    if (owned.profileStatus !== "ACTIVE") return fail(403, "This client's profile is hidden or restricted, so it can't be introduced.");
    fromId = owned.id;
    bureauId = user.bureau.id;
  } else if (user.role === "USER" && user.candidate) {
    if (!user.candidate.onboardedAt) return fail(403, "Complete your profile before sending interests.");
    if (user.candidate.profileStatus !== "ACTIVE") {
      return fail(403, user.candidate.profileStatus === "SUSPENDED" ? RESTRICTED_SENDER : HIDDEN_SENDER);
    }
    fromId = user.candidate.id;
  } else {
    return fail(403, "Forbidden");
  }
  if (fromId === toCandidateId) return fail(400, "You can't send an interest to this profile.");

  const limited = await rateLimit(`interest:${user.id}`, 60, 24 * 3600, "You have sent 60 interests today. You can send more tomorrow.");
  if (limited) return limited;

  const target = await prisma.candidateProfile.findFirst({
    where: { AND: [{ id: toCandidateId }, PUBLIC_PROFILE, ...(bureauId ? [{ OR: [{ visibleToBureaus: true }, { managedByBureauId: bureauId }] }] : [])] },
    select: { id: true, fullName: true, profileCode: true },
  });
  if (!target || (await isBlockedPair(fromId, toCandidateId))) return fail(404, "This profile isn't available.");

  const rows = await prisma.interest.findMany({
    where: {
      OR: [
        { fromCandidateId: fromId, toCandidateId },
        { fromCandidateId: toCandidateId, toCandidateId: fromId },
      ],
    },
  });
  const decision = decideSend(rows, fromId);

  if (decision.kind === "refused") {
    return fail(409, "They have already declined this interest, so it can't be sent again.");
  }
  if (decision.kind === "unchanged") {
    return NextResponse.json({ interest: rows.find((r) => r.id === decision.id), matched: false });
  }

  const interest =
    decision.kind === "accept"
      ? await prisma.interest.update({ where: { id: decision.id }, data: { status: "ACCEPTED" } })
      : await prisma.interest.upsert({
          where: { fromCandidateId_toCandidateId: { fromCandidateId: fromId, toCandidateId } },
          update: { status: "PENDING", note: note || null, initiatedByBureauId: bureauId },
          create: { fromCandidateId: fromId, toCandidateId, note: note || null, initiatedByBureauId: bureauId },
        });
  // Saying yes to someone who asked first is news of a match, not of a new interest.
  after(() => alertMember(fromId, toCandidateId, decision.kind === "accept" ? "match" : "interest"));

  if (bureauId && user.bureau) {
    await logAudit({
      actorUserId: user.id,
      actorRole: "BUREAU",
      action: "INTRO_SENT",
      entityType: "Interest",
      entityId: interest.id,
      summary: `${user.bureau.businessName} sent an introduction to ${target.fullName} (${target.profileCode}).`,
    });
  }
  return NextResponse.json({ interest, matched: decision.kind === "accept" }, { status: 201 });
}

const STALE = "This changed while you were looking. The list is now up to date.";

const respondSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["ACCEPTED", "DECLINED", "WITHDRAWN", "PENDING"]),
  /** The status the screen was showing. A change meant for one state must not land on another. */
  from: z.enum(["PENDING", "ACCEPTED", "DECLINED", "WITHDRAWN"]).optional(),
});

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || (!user.candidate && !user.bureau)) return fail(401, "Unauthorized");
  const parsed = respondSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Invalid update.");
  const { id, status, from } = parsed.data;

  const existing = await prisma.interest.findUnique({
    where: { id },
    include: {
      toCandidate: { select: { userId: true, managedByBureauId: true, profileStatus: true } },
      fromCandidate: { select: { userId: true, managedByBureauId: true } },
    },
  });
  if (!existing) return fail(404, "Interest not found.");

  const controls = (candidateId: string, c: { userId: string | null; managedByBureauId: string | null }) =>
    user.candidate?.id === candidateId ||
    Boolean(user.bureau && c.userId === null && c.managedByBureauId === user.bureau.id);
  const isRecipient = controls(existing.toCandidateId, existing.toCandidate);
  const isSender = controls(existing.fromCandidateId, existing.fromCandidate);
  if (!isRecipient && !isSender) return fail(404, "Interest not found.");

  const actor = status === "WITHDRAWN" ? "sender" : "recipient";
  if (actor === "sender" ? !isSender : !isRecipient) {
    return fail(403, actor === "sender" ? "Only the sender can withdraw." : "Only the recipient can respond.");
  }
  if (existing.status === status) return NextResponse.json({ interest: { id, status } });
  // "Decline" or "Withdraw" on a stale card would otherwise end a match made since.
  if (from && existing.status !== from) return fail(409, STALE);
  if (!canTransition(existing.status, status, actor)) return fail(409, STALE);
  if (status === "ACCEPTED") {
    if (user.candidate?.id !== existing.toCandidateId && user.bureau?.approvalStatus !== "APPROVED") {
      return fail(403, "Your bureau must be approved before accepting interests.");
    }
    // Accepting is saying yes, which a hidden profile cannot do either.
    if (user.candidate?.id === existing.toCandidateId && existing.toCandidate.profileStatus === "HIDDEN") {
      return fail(403, HIDDEN_SENDER);
    }
    if (existing.toCandidate.profileStatus === "SUSPENDED") {
      return fail(403, "Sutra has restricted this profile, so it can't accept interests. Contact Sutra.");
    }
    const sender = await prisma.candidateProfile.count({ where: { AND: [{ id: existing.fromCandidateId }, PUBLIC_PROFILE] } });
    if (!sender || (await isBlockedPair(existing.fromCandidateId, existing.toCandidateId))) {
      return fail(404, "This profile isn't available.");
    }
  }

  // Guard on the status we checked, so two simultaneous responses can't both apply.
  const changed = await prisma.interest.updateMany({
    where: { id, status: existing.status },
    data: { status },
  });
  if (changed.count === 0) return fail(409, STALE);
  if (status === "ACCEPTED") after(() => alertMember(existing.toCandidateId, existing.fromCandidateId, "match"));
  return NextResponse.json({ interest: { id, status } });
}
