import { NextResponse } from "next/server";
import { clientIp, fail, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { CONTACT_REPLY, RESET_REPLY, supportSchema } from "@/lib/support";

export const runtime = "nodejs";

/** Open to signed-out visitors. The reply never says whether an account exists. */
export async function POST(req: Request) {
  try {
    const byAddress = await rateLimit(`support-ip:${clientIp(req)}`, 5, 60 * 60);
    if (byAddress) return byAddress;
    const parsed = supportSchema.safeParse(await readJson(req));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(400, issue.message, undefined, { field: issue.path[0]?.toString() });
    }
    const data = parsed.data;
    // A message with only a phone number is counted against that number.
    const byEmail = await rateLimit(`support-email:${data.email || data.phone?.replace(/\D/g, "")}`, 3, 24 * 60 * 60);
    if (byEmail) return byEmail;

    const user = data.email ? await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } }) : null;
    await prisma.supportRequest.create({
      data: {
        kind: data.kind,
        email: data.email ?? "",
        phone: data.phone || null,
        userId: user?.id ?? null,
        ...(data.kind === "CONTACT" ? { name: data.name, message: data.message } : { dateOfBirth: data.dateOfBirth }),
      },
    });
    return NextResponse.json({ message: data.kind === "CONTACT" ? CONTACT_REPLY : RESET_REPLY });
  } catch (err) {
    console.error("Support request error:", err);
    return fail(500, "Something went wrong on our side. Try again shortly.");
  }
}
