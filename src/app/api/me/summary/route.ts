import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getSessionMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

/** Badge counts for the member navigation. */
export async function GET() {
  const user = await getSessionMember();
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
  return NextResponse.json({ pendingInterests, unreadMessages, profileViews });
}
