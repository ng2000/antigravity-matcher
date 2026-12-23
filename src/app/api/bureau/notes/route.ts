import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const notes = await prisma.bureauNote.findMany({
    where: { bureauId: user.bureau.id },
    include: {
      candidate: {
        select: {
          id: true,
          profileCode: true,
          fullName: true,
          city: true,
          profession: true,
          community: true,
          religion: true,
          avatarTone: true,
          managedByLabel: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ notes });
}

const noteSchema = z.object({
  candidateId: z.string().min(1),
  pipelineStage: z.enum([
    "SHORTLISTED",
    "SHARED",
    "FAMILY_INTERESTED",
    "MEETING_FIXED",
    "FINALIZED",
    "CLOSED",
  ]),
  note: z.string().max(1000).default(""),
});

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const raw = await readJson(req);
  const parsed = noteSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid note payload." }, { status: 400 });
  }

  const target = await prisma.candidateProfile.findFirst({
    where: {
      id: parsed.data.candidateId,
      OR: [
        { managedByBureauId: user.bureau.id },
        ...(user.bureau.approvalStatus === "APPROVED" ? [{ visibleToBureaus: true }] : []),
      ],
    },
    select: { id: true },
  });
  if (!target) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  const saved = await prisma.bureauNote.upsert({
    where: {
      bureauId_candidateId: {
        bureauId: user.bureau.id,
        candidateId: parsed.data.candidateId,
      },
    },
    update: {
      pipelineStage: parsed.data.pipelineStage,
      note: parsed.data.note,
    },
    create: {
      bureauId: user.bureau.id,
      candidateId: parsed.data.candidateId,
      pipelineStage: parsed.data.pipelineStage,
      note: parsed.data.note,
    },
  });

  return NextResponse.json({ note: saved });
}
