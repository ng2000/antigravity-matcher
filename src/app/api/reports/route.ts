import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const reportSchema = z.object({
  reportedCandidateId: z.string().min(1),
  reason: z.string().min(3).max(200),
  details: z.string().max(1000).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readJson(req);
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please provide a reason for the report." }, { status: 400 });
  }

  const limited = await rateLimit(`report:${user.id}`, 20, 24 * 3600);
  if (limited) return limited;
  const target = await prisma.candidateProfile.findUnique({
    where: { id: parsed.data.reportedCandidateId },
    select: { id: true },
  });
  if (!target) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  const report = await prisma.report.create({
    data: {
      reporterUserId: user.id,
      reportedCandidateId: parsed.data.reportedCandidateId,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
    },
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: "PROFILE_REPORTED",
    entityType: "Report",
    entityId: report.id,
    summary: `Report submitted: ${parsed.data.reason}`,
  });

  return NextResponse.json({ report }, { status: 201 });
}
