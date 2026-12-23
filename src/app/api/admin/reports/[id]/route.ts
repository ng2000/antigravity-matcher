import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  status: z.enum(["OPEN", "RESOLVED", "DISMISSED"]),
  resolutionNote: z.string().max(500).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid status." }, { status: 400 });

  const report = await prisma.report.update({
    where: { id: (await context.params).id },
    data: {
      status: parsed.data.status,
      resolutionNote: parsed.data.resolutionNote ?? null,
    },
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "ADMIN",
    action: `REPORT_${parsed.data.status}`,
    entityType: "Report",
    entityId: report.id,
    summary: `Admin marked report as ${parsed.data.status}.`,
  });

  return NextResponse.json({ report });
}
