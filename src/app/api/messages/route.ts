import { after, NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, getSessionMember } from "@/lib/auth";
import { calcAge } from "@/lib/matching";
import { contactPersonFor } from "@/lib/privacy";
import { alertMember } from "@/lib/push-alert";
import { rateLimit } from "@/lib/rate-limit";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";
const PAGE = 50;

const between = (a: string, b: string) => ({
  OR: [
    { fromCandidateId: a, toCandidateId: b },
    { fromCandidateId: b, toCandidateId: a },
  ],
});

const RESTRICTED = "Sutra has restricted your profile, so chat is closed. Contact Sutra.";
const CLOSED = "This chat is closed because you are no longer matched.";

/** Chat needs a mutual match, no block, and a visible member with a real account on the other side. */
async function canChat(me: string, peerId: string): Promise<boolean> {
  const [match, peer] = await Promise.all([
    prisma.interest.findFirst({ where: { status: "ACCEPTED", ...between(me, peerId) }, select: { id: true } }),
    prisma.candidateProfile.findFirst({
      where: { AND: [{ id: peerId, userId: { not: null } }, PUBLIC_PROFILE, notBlockedWith(me)] },
      select: { id: true },
    }),
  ]);
  return Boolean(match && peer);
}

export async function GET(req: Request) {
  const user = await getSessionMember();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const me = user.candidate.id;
  const { searchParams } = new URL(req.url);
  const peerId = searchParams.get("peerId");

  if (peerId) {
    if (user.candidate.profileStatus === "SUSPENDED") return fail(403, RESTRICTED);
    const afterId = searchParams.get("afterId");
    const beforeId = searchParams.get("beforeId");
    const cursor = afterId || beforeId;
    if (cursor && !(await prisma.message.findFirst({ where: { id: cursor, ...between(me, peerId) }, select: { id: true } }))) {
      return fail(400, "Invalid message cursor.");
    }

    // The three reads run together; nothing is sent unless the match still stands.
    const [allowed, found, lastRead] = await Promise.all([
      canChat(me, peerId),
      prisma.message.findMany({
        where: between(me, peerId),
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        orderBy: afterId ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
        take: afterId ? 200 : PAGE + 1,
      }),
      prisma.message.findFirst({
        where: { fromCandidateId: me, toCandidateId: peerId, readAt: { not: null } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      }),
    ]);
    if (!allowed) return fail(403, CLOSED);
    const hasOlder = !afterId && found.length > PAGE;
    const messages = afterId ? found : found.slice(0, PAGE).reverse();
    // The read marker is written only when something is unread.
    if (messages.some((m) => m.fromCandidateId === peerId && !m.readAt)) {
      await prisma.message.updateMany({
        where: { fromCandidateId: peerId, toCandidateId: me, readAt: null },
        data: { readAt: new Date() },
      });
    }
    return NextResponse.json({ messages, hasOlder, lastReadId: lastRead?.id ?? null });
  }

  const visible = { AND: [PUBLIC_PROFILE, notBlockedWith(me), { userId: { not: null } }] };
  const person = {
    select: {
      id: true,
      profileCode: true,
      fullName: true,
      dateOfBirth: true,
      city: true,
      profession: true,
      avatarTone: true,
      managedByLabel: true,
      contactPhone: true,
      user: { select: { fullName: true } },
      photos: { select: { id: true, sortOrder: true, isPrimary: true }, orderBy: { sortOrder: "asc" as const }, take: 1 },
    },
  };
  const [matches, lastMessages, unread] = await Promise.all([
    prisma.interest.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { fromCandidateId: me, toCandidate: { is: visible } },
          { toCandidateId: me, fromCandidate: { is: visible } },
        ],
      },
      include: { fromCandidate: person, toCandidate: person },
    }),
    prisma.$queryRaw<{ peerId: string; body: string; mine: boolean; createdAt: Date }[]>`
      SELECT DISTINCT ON ("peerId") "peerId", "body", "mine", "createdAt" FROM (
        SELECT CASE WHEN "fromCandidateId" = ${me} THEN "toCandidateId" ELSE "fromCandidateId" END AS "peerId",
               "body", "fromCandidateId" = ${me} AS "mine", "createdAt", "id"
        FROM "Message" WHERE "fromCandidateId" = ${me} OR "toCandidateId" = ${me}
      ) m ORDER BY "peerId", "createdAt" DESC, "id" DESC`,
    prisma.message.groupBy({
      by: ["fromCandidateId"],
      where: { toCandidateId: me, readAt: null },
      _count: { _all: true },
    }),
  ]);

  const lastByPeer = new Map(lastMessages.map((m) => [m.peerId, m]));
  const unreadByPeer = new Map(unread.map((u) => [u.fromCandidateId, u._count._all]));
  const seen = new Set<string>();
  const threads = matches
    .flatMap((i) => {
      const other = i.fromCandidateId === me ? i.toCandidate : i.fromCandidate;
      if (seen.has(other.id)) return [];
      seen.add(other.id);
      const last = lastByPeer.get(other.id);
      return [
        {
          candidateId: other.id,
          interestId: i.id,
          iSentInterest: i.fromCandidateId === me,
          profileCode: other.profileCode,
          fullName: other.fullName,
          age: calcAge(other.dateOfBirth),
          city: other.city,
          profession: other.profession,
          avatarTone: other.avatarTone,
          photos: other.photos,
          // Every thread is a match, so the number is the member's to call.
          contactPhone: other.contactPhone,
          contactPerson: contactPersonFor(other, other.user?.fullName, { matched: true, privileged: false }),
          lastMessage: last?.body ?? null,
          lastMessageMine: last?.mine ?? false,
          lastMessageAt: last?.createdAt ?? i.updatedAt,
          unread: unreadByPeer.get(other.id) ?? 0,
        },
      ];
    })
    .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime());

  return NextResponse.json({ threads });
}

const messageSchema = z.object({
  toCandidateId: z.string().min(1),
  body: z.string().trim().min(1).max(1000),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const parsed = messageSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Write a message of up to 1,000 characters.");
  const { toCandidateId, body } = parsed.data;

  const limited = await rateLimit(`message:${user.id}`, 40, 60);
  if (limited) return limited;
  if (user.candidate.profileStatus === "SUSPENDED") return fail(403, RESTRICTED);
  if (!(await canChat(user.candidate.id, toCandidateId))) return fail(403, CLOSED);
  const message = await prisma.message.create({
    data: { fromCandidateId: user.candidate.id, toCandidateId, body },
  });
  const from = user.candidate.id;
  after(() => alertMember(from, toCandidateId, "message"));
  return NextResponse.json({ message }, { status: 201 });
}
