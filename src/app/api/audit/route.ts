import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { APP_NAME } from "@/lib/branding";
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
    select: { id: true, fullName: true, profileCode: true, managedByBureauId: true },
  });
  if (!profile) return NextResponse.json({ ok: false }, { status: 404 });

  // A biodata is for the member's own profile, a bureau's own client, or an accepted match.
  if (parsed.data.action === "BIODATA_EXPORTED" && user.role !== "ADMIN") {
    const own = user.bureau ? profile.managedByBureauId === user.bureau.id : profile.id === user.candidate?.id;
    const mine = user.bureau ? { is: { managedByBureauId: user.bureau.id } } : { is: { id: user.candidate?.id ?? "" } };
    const allowed = own || Boolean(await prisma.interest.findFirst({
      where: { status: "ACCEPTED", OR: [{ fromCandidateId: profile.id, toCandidate: mine }, { toCandidateId: profile.id, fromCandidate: mine }] },
      select: { id: true },
    }));
    if (!allowed) return NextResponse.json({ error: "Biodata opens after you match." }, { status: 403 });
  }

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: parsed.data.action,
    entityType: "CandidateProfile",
    entityId: profile.id,
    summary: `${SUMMARIES[parsed.data.action]} ${profile.fullName} (${profile.profileCode}).`,
  });

  // The line printed on the page says whose copy it is.
  const viewer = user.candidate?.profileCode ?? user.bureau?.businessName ?? "an administrator";
  const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return NextResponse.json({ ok: true, savedFrom: `Saved from ${APP_NAME} by ${viewer} on ${date}` });
}
