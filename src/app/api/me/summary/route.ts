import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getSessionMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NOTICE_WINDOW } from "@/lib/push";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

/** Badge counts for the member navigation, and what a notification that just arrived was for. */
export async function GET(req: Request) {
  // A phone woken by a notification asks too, and that is not the member using Sutra.
  const user = await getSessionMember({ touch: !new URL(req.url).searchParams.has("push") });
  if (!user?.candidate) return fail(401, "Unauthorized");
  const me = user.candidate.id;
  const visible = { AND: [PUBLIC_PROFILE, notBlockedWith(me)] };
  const [pendingInterests, profileViews, unreadMessages] = await Promise.all([
    prisma.interest.count({ where: { toCandidateId: me, status: "PENDING", fromCandidate: { is: visible } } }),
    prisma.profileView.count({ where: { viewedId: me, viewedAt: { gte: new Date(Date.now() - 30 * 86_400_000) }, viewer: { is: visible } } }),
    prisma.message.count({
      where: {
        toCandidateId: me,
        readAt: null,
        fromCandidate: {
          is: {
            AND: [
              visible,
              {
                OR: [
                  { interestsSent: { some: { toCandidateId: me, status: "ACCEPTED" } } },
                  { interestsReceived: { some: { fromCandidateId: me, status: "ACCEPTED" } } },
                ],
              },
            ],
          },
        },
      },
    }),
  ]);
  // Interests this member sent that were accepted, with nothing said yet either way.
  const accepted = await prisma.interest.findMany({
    where: {
      fromCandidateId: me,
      status: "ACCEPTED",
      toCandidate: { is: { AND: [visible, { messagesSent: { none: { toCandidateId: me } } }, { messagesReceived: { none: { fromCandidateId: me } } }] } },
    },
    select: {
      toCandidate: {
        select: {
          id: true,
          userId: true,
          fullName: true,
          avatarTone: true,
          photos: { select: { id: true, sortOrder: true, isPrimary: true }, orderBy: { sortOrder: "asc" }, take: 1 },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  const alert = await prisma.pushSubscription.findFirst({
    where: { userId: user.id, lastSentAt: { gte: new Date(Date.now() - NOTICE_WINDOW) } },
    orderBy: { lastSentAt: "desc" },
    select: { lastKind: true },
  });
  const matches = accepted.map(({ toCandidate: { userId, ...person } }) => ({ ...person, canChat: userId !== null }));
  return NextResponse.json({
    notice: alert?.lastKind ?? null,
    pendingInterests,
    unreadMessages,
    profileViews,
    newMatches: matches.length,
    newMatchIds: matches.map((m) => ({ id: m.id, canChat: m.canChat })),
    // For the match sheet.
    people: matches.slice(0, 3),
  });
}
