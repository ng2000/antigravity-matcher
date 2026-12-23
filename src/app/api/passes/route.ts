import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const { candidateId } = await readJson(req);
  const me = user.candidate.id;
  if (typeof candidateId !== "string" || candidateId === me) return fail(400, "Choose a profile.");
  if (!(await prisma.candidateProfile.findUnique({ where: { id: candidateId }, select: { id: true } }))) {
    return fail(404, "Profile not found.");
  }
  await prisma.pass.upsert({
    where: { ownerId_targetId: { ownerId: me, targetId: candidateId } },
    update: {},
    create: { ownerId: me, targetId: candidateId },
  });
  return NextResponse.json({ ok: true });
}

/** Undo one profile, or bring everyone back when no candidateId is given. */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const targetId = new URL(req.url).searchParams.get("candidateId");
  const { count } = await prisma.pass.deleteMany({
    where: { ownerId: user.candidate.id, ...(targetId ? { targetId } : {}) },
  });
  return NextResponse.json({ ok: true, count });
}
