import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  approvalStatus: z.enum(["APPROVED", "PENDING", "REJECTED"]),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid status." }, { status: 400 });

  const id = (await context.params).id;
  if (!(await prisma.bureauProfile.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ error: "Bureau not found." }, { status: 404 });
  }
  const bureau = await prisma.bureauProfile.update({
    where: { id: (await context.params).id },
    data: { approvalStatus: parsed.data.approvalStatus },
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "ADMIN",
    action: `BUREAU_${parsed.data.approvalStatus}`,
    entityType: "BureauProfile",
    entityId: bureau.id,
    summary: `Admin set bureau "${bureau.businessName}" to ${parsed.data.approvalStatus}.`,
  });

  return NextResponse.json({ bureau });
}
