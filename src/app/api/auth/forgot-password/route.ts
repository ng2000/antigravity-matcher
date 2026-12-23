import { randomBytes } from "node:crypto";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { clientIp, fail, readJson } from "@/lib/api";
import { hashToken } from "@/lib/auth";
import { APP_NAME, APP_URL } from "@/lib/branding";
import { emailConfigured, sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!emailConfigured()) return fail(503, "Password reset by email isn't available yet.");
  const parsed = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Enter a valid email address.");
  const { email } = parsed.data;
  const limited =
    (await rateLimit(`forgot-ip:${clientIp(req)}`, 10, 3600)) || (await rateLimit(`forgot:${email}`, 3, 3600));
  if (limited) return limited;

  // The work happens after responding, so neither content nor timing reveals whether the account exists.
  after(async () => {
    try {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
      if (!user || user.status !== "ACTIVE") return;
      const token = randomBytes(32).toString("hex");
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.passwordResetToken.create({
        data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) },
      });
      await sendEmail({
        to: email,
        subject: `Reset your ${APP_NAME} password`,
        text: `Someone asked to reset the password for this ${APP_NAME} account.\n\nChoose a new password here (the link works once, for one hour):\n${APP_URL}/reset-password#${token}\n\nIf this wasn't you, ignore this email and your password stays the same.`,
      });
    } catch (error) {
      console.error("Password reset email failed.", error);
    }
  });
  return NextResponse.json({ ok: true });
}
