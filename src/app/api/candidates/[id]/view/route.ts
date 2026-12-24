import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isBlockedPair, PUBLIC_PROFILE } from "@/lib/visibility";

export const runtime = "nodejs";

/** A member opened a full profile from a list that already held it, so no detail request was made. */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  if (user.role !== "USER" || !user.candidate) return fail(403, "Forbidden");
  const viewerId = user.candidate.id;
  const viewedId = (await context.params).id;
  if (viewedId === viewerId) return NextResponse.json({ ok: true });
  const visible = await prisma.candidateProfile.count({ where: { AND: [{ id: viewedId }, PUBLIC_PROFILE] } });
  if (!visible || (await isBlockedPair(viewerId, viewedId))) return fail(404, "This profile isn't available.");
  await prisma.profileView.upsert({
    where: { viewerId_viewedId: { viewerId, viewedId } },
    update: { viewedAt: new Date() },
    create: { viewerId, viewedId },
  });
  return NextResponse.json({ ok: true });
}
