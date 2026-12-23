import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

const toggleSchema = z.object({
  targetCandidateId: z.string().min(1),
  folder: z.string().max(60).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readJson(req);
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid shortlist request." }, { status: 400 });
  }

  const { targetCandidateId } = parsed.data;
  const target = await prisma.candidateProfile.findFirst({
    where: { AND: [{ id: targetCandidateId }, ...(user.candidate ? [PUBLIC_PROFILE, notBlockedWith(user.candidate.id)] : [])] },
    select: { id: true },
  });
  if (!target || targetCandidateId === user.candidate?.id) {
    return NextResponse.json({ error: "This profile isn't available." }, { status: 404 });
  }

  if (user.role === "USER" && user.candidate) {
    const existing = await prisma.shortlist.findFirst({
      where: {
        ownerCandidateId: user.candidate.id,
        targetCandidateId: parsed.data.targetCandidateId,
      },
    });
    if (existing) {
      await prisma.shortlist.delete({ where: { id: existing.id } });
      return NextResponse.json({ shortlisted: false });
    }
    await prisma.shortlist.create({
      data: {
        ownerCandidateId: user.candidate.id,
        targetCandidateId: parsed.data.targetCandidateId,
        folder: parsed.data.folder || "Favorites",
      },
    });
    return NextResponse.json({ shortlisted: true });
  }

  if (user.role === "BUREAU" && user.bureau) {
    const existing = await prisma.shortlist.findFirst({
      where: {
        bureauId: user.bureau.id,
        targetCandidateId: parsed.data.targetCandidateId,
      },
    });
    if (existing) {
      await prisma.shortlist.delete({ where: { id: existing.id } });
      return NextResponse.json({ shortlisted: false });
    }
    await prisma.shortlist.create({
      data: {
        bureauId: user.bureau.id,
        targetCandidateId: parsed.data.targetCandidateId,
        folder: parsed.data.folder || "Bureau Picks",
      },
    });
    return NextResponse.json({ shortlisted: true });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
