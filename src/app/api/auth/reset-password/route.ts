import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, fail, readJson } from "@/lib/api";
import { hashToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, "This reset link isn't valid."),
  password: z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer."),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message || "Check the form and try again.");
  const limited = await rateLimit(`reset-ip:${clientIp(req)}`, 20, 3600);
  if (limited) return limited;

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const done = await prisma.$transaction(async (tx) => {
    const tokenHash = hashToken(parsed.data.token);
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) return false;
    const { userId } = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } });
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    return true;
  });
  if (!done) return fail(400, "This reset link has expired or was already used.");
  return NextResponse.json({ ok: true });
}
