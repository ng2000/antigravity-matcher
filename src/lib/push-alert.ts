import { prisma } from "@/lib/prisma";
import { notify, type PushKind } from "@/lib/push";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

/**
 * Tells a member that something happened, checked again at the moment of sending: nothing goes for
 * someone blocked or hidden, or for an interest or match that has since been taken back. Members only.
 */
export async function alertMember(fromId: string, toId: string, kind: PushKind): Promise<void> {
  try {
    const [actor, recipient, link] = await Promise.all([
      prisma.candidateProfile.findFirst({ where: { AND: [{ id: fromId }, PUBLIC_PROFILE, notBlockedWith(toId)] }, select: { id: true } }),
      prisma.candidateProfile.findUnique({ where: { id: toId }, select: { profileStatus: true, user: { select: { id: true, role: true, status: true } } } }),
      prisma.interest.findFirst({
        where:
          kind === "interest"
            ? { fromCandidateId: fromId, toCandidateId: toId, status: "PENDING" }
            : { status: "ACCEPTED", OR: [{ fromCandidateId: fromId, toCandidateId: toId }, { fromCandidateId: toId, toCandidateId: fromId }] },
        select: { id: true },
      }),
    ]);
    const user = recipient?.user;
    if (!actor || !link || recipient?.profileStatus === "SUSPENDED" || user?.role !== "USER" || user.status !== "ACTIVE") return;
    await notify(user.id, kind);
  } catch {}
}

/** A phone that has been signed out stops getting alerts. `keep` is the address of the one still in use. */
export async function forgetPhones(userId: string, keep?: unknown): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { userId, ...(typeof keep === "string" ? { NOT: { endpoint: keep } } : {}) } });
}
