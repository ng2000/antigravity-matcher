import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const reportSchema = z.object({
  reportedCandidateId: z.string().min(1),
  reason: z.string().min(3).max(200),
  details: z.string().max(1000).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please provide a reason for the report." }, { status: 400 });
  }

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
