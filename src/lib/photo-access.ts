import { prisma } from "@/lib/prisma";
import { isBlockedPair, PUBLIC_PROFILE } from "@/lib/visibility";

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

  const isPublic = await prisma.candidateProfile.count({ where: { AND: [{ id: candidate.id }, PUBLIC_PROFILE] } });
  if (!isPublic) return DENIED;

  // Who, on the viewer's side, could have been accepted by this person.
  let viewerSide;
  if (viewer.role === "USER" && viewer.candidate) {
    if (await isBlockedPair(viewer.candidate.id, candidate.id)) return DENIED;
    viewerSide = { id: viewer.candidate.id };
  } else if (viewer.role === "BUREAU" && viewer.bureau) {
    if (viewer.bureau.approvalStatus !== "APPROVED" || !candidate.visibleToBureaus) return DENIED;
    viewerSide = { managedByBureauId: viewer.bureau.id, userId: null };
  } else {
    return DENIED;
  }
  if (!candidate.blurPhotos) return ORIGINAL;

  const matched = await prisma.interest.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { toCandidateId: candidate.id, fromCandidate: { is: viewerSide } },
        { fromCandidateId: candidate.id, toCandidate: { is: viewerSide } },
      ],
    },
    select: { id: true },
  });
  return { allowed: true, showOriginal: Boolean(matched) };
}
