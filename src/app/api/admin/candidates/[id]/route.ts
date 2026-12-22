import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  verificationStatus: z.enum(["PENDING", "VERIFIED", "FLAGGED"]).optional(),
  profileStatus: z.enum(["ACTIVE", "HIDDEN", "SUSPENDED"]).optional(),
});

export async function PATCH(req: Request, context: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid update." }, { status: 400 });

  const candidate = await prisma.candidateProfile.update({
    where: { id: context.params.id },
    data: parsed.data,
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "ADMIN",
    action: "CANDIDATE_MODERATED",
    entityType: "CandidateProfile",
    entityId: candidate.id,
    summary: `Admin updated ${candidate.fullName} (${candidate.profileCode}): ${JSON.stringify(parsed.data)}`,
  });

  return NextResponse.json({ candidate });
}
