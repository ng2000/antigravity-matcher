import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const NOTE = "Write a short note about what you did.";
const schema = z.object({
  status: z.enum(["DONE", "DISMISSED"], { error: "Choose how to close the request." }),
  note: z.string({ error: NOTE }).trim().min(1, NOTE).max(500, "Keep the note under 500 characters."),
});

/** Closes a request. It never changes the account. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") return fail(403, "Admin access required.");
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, parsed.error.issues[0].message);

  const { id } = await context.params;
  const { count } = await prisma.supportRequest.updateMany({
    where: { id, status: "OPEN" },
    data: { ...parsed.data, handledByUserId: admin.id, handledAt: new Date() },
  });
  if (!count) return fail(409, "This request is already closed. The list is now up to date.");
  const closed = await prisma.supportRequest.findUnique({ where: { id }, select: { kind: true, user: { select: { candidate: { select: { profileCode: true } } } } } });
  const code = closed?.user?.candidate?.profileCode;

  await logAudit({
    actorUserId: admin.id,
    actorRole: "ADMIN",
    action: "SUPPORT_REQUEST_CLOSED",
    entityType: "SupportRequest",
    entityId: id,
    summary: `${closed?.kind === "PASSWORD_RESET" ? "Password reset request" : "Contact message"}${code ? ` for ${code}` : ""} closed: ${parsed.data.note}`,
  });
  return NextResponse.json({ ok: true });
}
