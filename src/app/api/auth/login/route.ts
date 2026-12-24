import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { clientIp, fail, readJson } from "@/lib/api";
import { createSession, dashboardPathForRole } from "@/lib/auth";
import { safeNext } from "@/lib/next-path";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  next: z.string().optional().catch(undefined),
});

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export async function POST(req: Request) {
  try {
    const parsed = loginSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, "Enter a valid email and password.");
    const { email, password } = parsed.data;
    const ip = clientIp(req);
    const limited =
      (await rateLimit(`login-ip:${ip}`, 60, 15 * 60)) || (await rateLimit(`login:${ip}:${email}`, 8, 15 * 60));
    if (limited) return limited;

    const user = await prisma.user.findUnique({ where: { email } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) return fail(401, "That email and password don't match.");
    if (user.status !== "ACTIVE") return fail(403, "This account is unavailable. Contact Sutra.", undefined, { support: true });

    await prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
    await createSession(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      redirectTo: safeNext(parsed.data.next) || dashboardPathForRole(user.role),
    });
  } catch (err) {
    console.error("Login error:", err);
    return fail(500, "We couldn't sign you in just now. Try again shortly.");
  }
}
