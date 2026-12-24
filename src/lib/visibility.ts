import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Profiles that may be shown to anyone other than their owner or managing bureau. */
export const PUBLIC_PROFILE: Prisma.CandidateProfileWhereInput = {
  profileStatus: "ACTIVE",
  onboardedAt: { not: null },
  // A bureau's client is shown only while its bureau is approved and the bureau's account active.
  OR: [
    { userId: null, managedByBureau: { is: { approvalStatus: "APPROVED", user: { status: "ACTIVE" } } } },
    { user: { is: { status: "ACTIVE" } } },
  ],
};

/** For bureau lists: leaves out anyone who blocked, or was blocked by, one of this bureau's clients. */
export function notBlockedWithBureau(bureauId: string): Prisma.CandidateProfileWhereInput {
  return {
    blocksReceived: { none: { blocker: { is: { managedByBureauId: bureauId } } } },
    blocksMade: { none: { blocked: { is: { managedByBureauId: bureauId } } } },
  };
}

/** The profiles a bureau may list: its own clients and, once approved, visible members who allow bureaus. */
export function bureauMayList(bureau: { id: string; approvalStatus: string }): Prisma.CandidateProfileWhereInput {
  const others = { AND: [PUBLIC_PROFILE, { visibleToBureaus: true }, notBlockedWithBureau(bureau.id)] };
  return { OR: [{ managedByBureauId: bureau.id }, ...(bureau.approvalStatus === "APPROVED" ? [others] : [])] };
}

/** Excludes anyone this member blocked or was blocked by. */
export function notBlockedWith(candidateId: string): Prisma.CandidateProfileWhereInput {
  return {
    blocksReceived: { none: { blockerId: candidateId } },
    blocksMade: { none: { blockedId: candidateId } },
  };
}

/** The one check for an id a bureau passes to act for a client: its own offline client, or nothing. */
export async function ownClient(bureauId: string, id: string) {
  return prisma.candidateProfile.findFirst({ where: { id, managedByBureauId: bureauId, userId: null } });
}

export async function isBlockedPair(a: string, b: string): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return Boolean(block);
}
