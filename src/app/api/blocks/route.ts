import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const blocks = await prisma.block.findMany({
    where: { blockerId: user.candidate.id },
    select: { blocked: { select: { id: true, fullName: true, profileCode: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ blocked: blocks.map((b) => b.blocked) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const { candidateId } = await readJson(req);
  const me = user.candidate.id;
  if (typeof candidateId !== "string" || candidateId === me) return fail(400, "Choose a profile to block.");
  if (!(await prisma.candidateProfile.findUnique({ where: { id: candidateId }, select: { id: true } }))) {
    return fail(404, "Profile not found.");
  }
  // Blocking also ends any match or open interest, so unblocking later never restores contact.
  await prisma.$transaction([
    prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: me, blockedId: candidateId } },
      update: {},
      create: { blockerId: me, blockedId: candidateId },
    }),
    prisma.interest.updateMany({
      where: { fromCandidateId: candidateId, toCandidateId: me, status: { in: ["PENDING", "ACCEPTED"] } },
      data: { status: "DECLINED" },
    }),
    prisma.interest.updateMany({
      where: { fromCandidateId: me, toCandidateId: candidateId, status: { in: ["PENDING", "ACCEPTED"] } },
      data: { status: "WITHDRAWN" },
    }),
    prisma.shortlist.deleteMany({
      where: {
        OR: [
          { ownerCandidateId: me, targetCandidateId: candidateId },
          { ownerCandidateId: candidateId, targetCandidateId: me },
        ],
      },
    }),
  ]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const candidateId = new URL(req.url).searchParams.get("candidateId");
  if (!candidateId) return fail(400, "Choose a profile to unblock.");
  await prisma.block.deleteMany({ where: { blockerId: user.candidate.id, blockedId: candidateId } });
  return NextResponse.json({ ok: true });
}
