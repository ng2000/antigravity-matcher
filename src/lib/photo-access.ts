import { prisma } from "@/lib/prisma";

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
  profileStatus: string;
  visibleToBureaus: boolean;
  blurPhotos: boolean;
};

export async function getPhotoAccess(
  viewer: PhotoViewer,
  candidate: PhotoCandidate
): Promise<{ allowed: boolean; showOriginal: boolean }> {
  const isOwner =
    viewer.candidate?.id === candidate.id || candidate.userId === viewer.id;
  const managesCandidate = Boolean(
    viewer.bureau?.id && candidate.managedByBureauId === viewer.bureau.id
  );

  if (viewer.role === "ADMIN" || isOwner) {
    return { allowed: true, showOriginal: true };
  }

  if (managesCandidate && viewer.bureau) {
    if (!candidate.blurPhotos) return { allowed: true, showOriginal: true };

    const acceptedIntroduction = await prisma.interest.findFirst({
      where: {
        initiatedByBureauId: viewer.bureau.id,
        status: "ACCEPTED",
        OR: [
          { fromCandidateId: candidate.id },
          { toCandidateId: candidate.id },
        ],
      },
      select: { id: true },
    });

    return { allowed: true, showOriginal: Boolean(acceptedIntroduction) };
  }

  if (candidate.profileStatus !== "ACTIVE") {
    return { allowed: false, showOriginal: false };
  }

  if (viewer.role === "USER" && viewer.candidate) {
    if (!candidate.blurPhotos) return { allowed: true, showOriginal: true };

    const acceptedInterest = await prisma.interest.findFirst({
      where: {
        status: "ACCEPTED",
        OR: [
          { fromCandidateId: viewer.candidate.id, toCandidateId: candidate.id },
          { fromCandidateId: candidate.id, toCandidateId: viewer.candidate.id },
        ],
      },
      select: { id: true },
    });

    return { allowed: true, showOriginal: Boolean(acceptedInterest) };
  }

  if (viewer.role === "BUREAU" && viewer.bureau) {
    if (
      viewer.bureau.approvalStatus !== "APPROVED" ||
      !candidate.visibleToBureaus
    ) {
      return { allowed: false, showOriginal: false };
    }

    if (!candidate.blurPhotos) return { allowed: true, showOriginal: true };

    const acceptedIntroduction = await prisma.interest.findFirst({
      where: {
        initiatedByBureauId: viewer.bureau.id,
        status: "ACCEPTED",
        OR: [
          { fromCandidateId: candidate.id },
          { toCandidateId: candidate.id },
        ],
      },
      select: { id: true },
    });

    return { allowed: true, showOriginal: Boolean(acceptedIntroduction) };
  }

  return { allowed: false, showOriginal: false };
}
