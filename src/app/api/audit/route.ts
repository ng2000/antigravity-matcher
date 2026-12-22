import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const auditSchema = z.object({
  action: z.enum(["BIODATA_EXPORTED", "CONTACT_VIEWED"]),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  summary: z.string().min(1).max(300),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = auditSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    ...parsed.data,
  });

  return NextResponse.json({ ok: true });
}
