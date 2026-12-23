import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  password: z.string().min(8).max(128),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Password must be between 8 and 128 characters." }, { status: 400 });
  }

  const target = await prisma.user.findUnique({
    where: { id: (await context.params).id },
    select: { id: true, email: true },
  });
  if (!target) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: target.id },
      data: { passwordHash },
    }),
    prisma.session.deleteMany({ where: { userId: target.id } }),
  ]);

  await logAudit({
    actorUserId: admin.id,
    actorRole: "ADMIN",
    action: "USER_PASSWORD_RESET",
    entityType: "User",
    entityId: target.id,
    summary: `Admin reset the password for ${target.email}; all active sessions were revoked.`,
  });

  return NextResponse.json({ success: true });
}
