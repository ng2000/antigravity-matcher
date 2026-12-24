import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { destroyOtherSessions, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { forgetPhones } from "@/lib/push-alert";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer."),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message || "Check both passwords.", undefined, { field: parsed.error.issues[0]?.path.join(".") });
  const limited = await rateLimit(`password-check:${user.id}`, 5, 15 * 60);
  if (limited) return limited;
  if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return fail(400, "Your current password isn't correct.", undefined, { field: "currentPassword" });
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 10) },
  });
  await destroyOtherSessions(user.id);
  await forgetPhones(user.id, body.endpoint);
  return NextResponse.json({ ok: true });
}
