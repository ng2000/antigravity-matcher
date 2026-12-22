import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { calcAge, computeMatchScore } from "@/lib/matching";
import { sanitizeCandidateForViewer } from "@/lib/privacy";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const candidate = await prisma.candidateProfile.findUnique({
    where: { id: context.params.id },
    include: {
      managedByBureau: {
        select: { id: true, businessName: true, city: true, contactPhone: true, approvalStatus: true },
      },
    },
  });

  if (!candidate) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  // Enforce bureau visibility opt-out
  if (
    user.role === "BUREAU" &&
    !candidate.visibleToBureaus &&
    candidate.managedByBureauId !== user.bureau?.id
  ) {
    return NextResponse.json({ error: "This user has opted out of bureau visibility." }, { status: 403 });
  }

  let hasMutualMatch = false;
  let interest = null;
  if (user.role === "USER" && user.candidate) {
    const found = await prisma.interest.findFirst({
      where: {
        OR: [
          { fromCandidateId: user.candidate.id, toCandidateId: candidate.id },
          { fromCandidateId: candidate.id, toCandidateId: user.candidate.id },
        ],
      },
    });
    if (found) {
      hasMutualMatch = found.status === "ACCEPTED";
      interest = {
        id: found.id,
        status: found.status,
        direction: found.fromCandidateId === user.candidate.id ? "sent" : "received",
      };
    }
  }

  const safe = sanitizeCandidateForViewer(candidate, {
    viewerRole: user.role,
    viewerCandidateId: user.candidate?.id,
    viewerBureauId: user.bureau?.id,
    hasMutualMatch,
  });

  const match = computeMatchScore(candidate, user.candidate?.preference);
  let bureauNote = null;
  if (user.role === "BUREAU" && user.bureau) {
    bureauNote = await prisma.bureauNote.findUnique({
      where: {
        bureauId_candidateId: {
          bureauId: user.bureau.id,
          candidateId: candidate.id,
        },
      },
    });
  }

  return NextResponse.json({
    candidate: {
      ...safe,
      managedByBureau: candidate.managedByBureau,
      age: calcAge(candidate.dateOfBirth),
      matchScore: match.score,
      matchReasons: match.reasons,
      interest,
      bureauNote,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const candidate = await prisma.candidateProfile.findUnique({
    where: { id: context.params.id },
  });
  if (!candidate) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const canDelete =
    user.role === "ADMIN" ||
    (user.role === "BUREAU" && user.bureau && candidate.managedByBureauId === user.bureau.id);

  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.candidateProfile.delete({ where: { id: candidate.id } });
  return NextResponse.json({ ok: true });
}
