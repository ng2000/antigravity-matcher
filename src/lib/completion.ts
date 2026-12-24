import { computeCompletionScore } from "./matching";
import { prisma } from "./prisma";

/** Stores the checklist score again. Ranking reads the column, so it follows every photo change. */
export async function refreshCompletionScore(candidateId: string): Promise<void> {
  const profile = await prisma.candidateProfile.findUnique({ where: { id: candidateId } });
  if (!profile) return;
  const completionScore = computeCompletionScore(profile, await prisma.candidatePhoto.count({ where: { candidateId } }));
  if (completionScore !== profile.completionScore) {
    await prisma.candidateProfile.update({ where: { id: candidateId }, data: { completionScore } });
  }
}
