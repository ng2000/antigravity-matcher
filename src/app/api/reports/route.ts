import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { EVIDENCE_LIMIT, toEvidence } from "@/lib/report-records";

export const runtime = "nodejs";

const reportSchema = z.object({
  reportedCandidateId: z.string().min(1),
  reason: z.string().min(3).max(200),
  details: z.string().max(1000).optional(),
  /** Only says to attach them: the messages themselves are read here. */
  includeMessages: z.boolean().optional(),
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

  const me = user.candidate?.id;
  const them = parsed.data.reportedCandidateId;
  const messages = parsed.data.includeMessages && me
    ? await prisma.message.findMany({
        where: { OR: [{ fromCandidateId: me, toCandidateId: them }, { fromCandidateId: them, toCandidateId: me }] },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: EVIDENCE_LIMIT,
        select: { fromCandidateId: true, body: true, createdAt: true },
      })
    : [];

  const report = await prisma.report.create({
    data: {
      reporterUserId: user.id,
      reportedCandidateId: parsed.data.reportedCandidateId,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
      evidence: me ? toEvidence(messages, me) : null,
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

  const { evidence: _evidence, ...sent } = report;
  return NextResponse.json({ report: sent }, { status: 201 });
}
