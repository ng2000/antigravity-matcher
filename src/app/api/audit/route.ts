import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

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

  const body = await readJson(req);
  const parsed = auditSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const limited = await rateLimit(`audit:${user.id}`, 100, 3600);
  if (limited) return limited;
  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    ...parsed.data,
  });

  return NextResponse.json({ ok: true });
}
