import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Profiles that may be shown to anyone other than their owner or managing bureau. */
export const PUBLIC_PROFILE: Prisma.CandidateProfileWhereInput = {
  profileStatus: "ACTIVE",
  onboardedAt: { not: null },
  OR: [{ userId: null }, { user: { is: { status: "ACTIVE" } } }],
};

/** Excludes anyone this member blocked or was blocked by. */
export function notBlockedWith(candidateId: string): Prisma.CandidateProfileWhereInput {
  return {
    blocksReceived: { none: { blockerId: candidateId } },
    blocksMade: { none: { blockedId: candidateId } },
  };
}

export async function isBlockedPair(a: string, b: string): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return Boolean(block);
}
