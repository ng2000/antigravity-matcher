import { prisma } from "@/lib/prisma";

type PhotoActor = {
  role: string;
  candidate?: { id: string } | null;
  bureau?: { id: string } | null;
};

export async function canManageCandidatePhotos(
  user: PhotoActor,
  candidateId: string
): Promise<boolean> {
  if (user.role === "USER") {
    return user.candidate?.id === candidateId;
  }
  if (user.role === "ADMIN") {
    return Boolean(await prisma.candidateProfile.findUnique({
      where: { id: candidateId },
      select: { id: true },
    }));
  }
  if (user.role === "BUREAU" && user.bureau) {
    return Boolean(await prisma.candidateProfile.findFirst({
      where: {
        id: candidateId,
        userId: null,
        managedByBureauId: user.bureau.id,
      },
      select: { id: true },
    }));
  }
  return false;
}
