import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { plainError } from "@/lib/field-errors";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z
  .object({
    status: z.enum(["OPEN", "RESOLVED", "DISMISSED"]),
    resolutionNote: z.string().trim().max(500).optional(),
    suspendProfile: z.boolean().optional(),
  })
  .refine((data) => !data.suspendProfile || data.status === "RESOLVED", "A suspended profile resolves the report.");

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const parsed = schema.safeParse(await readJson(req), { error: plainError });
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { status, resolutionNote, suspendProfile } = parsed.data;

  const existing = await prisma.report.findUnique({
    where: { id: (await context.params).id },
    select: { id: true, status: true, reportedCandidateId: true, reportedCandidate: { select: { fullName: true, profileCode: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Report not found." }, { status: 404 });
  if (existing.status !== "OPEN" && status !== "OPEN") {
    return NextResponse.json({ error: "This report is already closed. The list is now up to date." }, { status: 409 });
  }

  // The suspension and the closing are saved together or not at all.
  const [report] = await prisma.$transaction([
    prisma.report.update({ where: { id: existing.id }, data: { status, resolutionNote: resolutionNote || null } }),
    ...(suspendProfile
      ? [prisma.candidateProfile.update({ where: { id: existing.reportedCandidateId }, data: { profileStatus: "SUSPENDED" }, select: { id: true } })]
      : []),
  ]);

  const { fullName, profileCode } = existing.reportedCandidate;
  const outcome = suspendProfile ? "resolved: profile suspended" : status === "DISMISSED" ? "dismissed: no action" : status === "OPEN" ? "reopened" : "resolved";
  await logAudit({
    actorUserId: user.id,
    actorRole: "ADMIN",
    action: `REPORT_${status}`,
    entityType: "Report",
    entityId: report.id,
    summary: `Report about ${fullName} (${profileCode}) ${outcome}.`,
  });

  return NextResponse.json({ report });
}
