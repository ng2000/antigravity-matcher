import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { bureauMayList, notBlockedWith, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

// The sentence is written here: a summary or a type sent by the browser is ignored.
const SUMMARIES = {
  BIODATA_EXPORTED: "Exported printable biodata for",
  CONTACT_VIEWED: "Viewed contact details of",
} as const;

const auditSchema = z.object({
  action: z.enum(["BIODATA_EXPORTED", "CONTACT_VIEWED"]),
  entityId: z.string().min(1).max(60),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readJson(req);
  const parsed = auditSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const limited = await rateLimit(`audit:${user.id}`, 100, 3600);
  if (limited) return limited;

  // Only about a profile this person can open.
  const openable =
    user.role === "ADMIN"
      ? {}
      : user.bureau
        ? bureauMayList(user.bureau)
        : user.candidate
          ? { OR: [{ id: user.candidate.id }, { AND: [PUBLIC_PROFILE, notBlockedWith(user.candidate.id)] }] }
          : { id: "" };
  const profile = await prisma.candidateProfile.findFirst({
    where: { AND: [{ id: parsed.data.entityId }, openable] },
    select: { id: true, fullName: true, profileCode: true },
  });
  if (!profile) return NextResponse.json({ ok: false }, { status: 404 });

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: parsed.data.action,
    entityType: "CandidateProfile",
    entityId: profile.id,
    summary: `${SUMMARIES[parsed.data.action]} ${profile.fullName} (${profile.profileCode}).`,
  });

  return NextResponse.json({ ok: true });
}
