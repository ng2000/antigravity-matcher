import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { bureauMayList, ownClient } from "@/lib/visibility";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const notes = await prisma.bureauNote.findMany({
    where: { bureauId: user.bureau.id, candidate: { is: bureauMayList(user.bureau) } },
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
    // Oldest first: the family that has waited longest is at the top of its stage.
    orderBy: { updatedAt: "asc" },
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
  forClientId: z.string().max(60).nullable().optional(),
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
    where: { AND: [{ id: parsed.data.candidateId }, bureauMayList(user.bureau)] },
    select: { id: true },
  });
  if (!target) return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  const { forClientId } = parsed.data;
  if (forClientId && !(await ownClient(user.bureau.id, forClientId))) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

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
      forClientId,
    },
    create: {
      bureauId: user.bureau.id,
      candidateId: parsed.data.candidateId,
      pipelineStage: parsed.data.pipelineStage,
      note: parsed.data.note,
      forClientId,
    },
  });

  return NextResponse.json({ note: saved });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const candidateId = new URL(req.url).searchParams.get("candidateId");
  if (!candidateId) return NextResponse.json({ error: "Missing profile id." }, { status: 400 });

  // Only this bureau's own note can match.
  await prisma.bureauNote.deleteMany({ where: { bureauId: user.bureau.id, candidateId } });
  return NextResponse.json({ ok: true });
}
