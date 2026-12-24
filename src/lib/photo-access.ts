import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

type PhotoViewer = {
  id: string;
  role: string;
  candidate?: { id: string } | null;
  bureau?: { id: string; approvalStatus: string } | null;
};

type PhotoCandidate = {
  id: string;
  userId: string | null;
  managedByBureauId: string | null;
  visibleToBureaus: boolean;
  blurPhotos: boolean;
};

const DENIED = { allowed: false, showOriginal: false };
const ORIGINAL = { allowed: true, showOriginal: true };

/** Same visibility rules as profiles: anyone who can't open the profile can't load its photos. */
export async function getPhotoAccess(
  viewer: PhotoViewer,
  candidate: PhotoCandidate
): Promise<{ allowed: boolean; showOriginal: boolean }> {
  const isOwner = viewer.candidate?.id === candidate.id || candidate.userId === viewer.id;
  const isManager = Boolean(viewer.bureau && candidate.managedByBureauId === viewer.bureau.id);
  if (viewer.role === "ADMIN" || isOwner || isManager) return ORIGINAL;

  // Who, on the viewer's side, could have been accepted by this person.
  let viewerSide: Prisma.CandidateProfileWhereInput;
  let unblocked: Prisma.CandidateProfileWhereInput = {};
  if (viewer.role === "USER" && viewer.candidate) {
    viewerSide = { id: viewer.candidate.id };
    unblocked = notBlockedWith(viewer.candidate.id);
  } else if (viewer.role === "BUREAU" && viewer.bureau) {
    if (viewer.bureau.approvalStatus !== "APPROVED" || !candidate.visibleToBureaus) return DENIED;
    viewerSide = { managedByBureauId: viewer.bureau.id, userId: null };
  } else {
    return DENIED;
  }

  // Visible, not blocked and matched or not, asked in one query.
  const found = await prisma.candidateProfile.findFirst({
    where: { AND: [{ id: candidate.id }, PUBLIC_PROFILE, unblocked] },
    select: {
      interestsReceived: { where: { status: "ACCEPTED", fromCandidate: { is: viewerSide } }, select: { id: true }, take: 1 },
      interestsSent: { where: { status: "ACCEPTED", toCandidate: { is: viewerSide } }, select: { id: true }, take: 1 },
    },
  });
  if (!found) return DENIED;
  if (!candidate.blurPhotos) return ORIGINAL;
  return { allowed: true, showOriginal: found.interestsReceived.length + found.interestsSent.length > 0 };
}
