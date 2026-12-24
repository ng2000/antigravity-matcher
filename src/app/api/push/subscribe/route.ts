import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { getSessionMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { allowedEndpoint } from "@/lib/push";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const PHONES = 5;

export async function POST(req: Request) {
  const user = await getSessionMember();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const limited = await rateLimit(`push:${user.id}`, 20, 3600);
  if (limited) return limited;
  const { endpoint } = await readJson(req);
  if (!allowedEndpoint(endpoint)) return fail(400, "Notifications can't be turned on in this browser.");
  const others = await prisma.pushSubscription.count({ where: { userId: user.id, endpoint: { not: endpoint } } });
  if (others >= PHONES) return fail(409, "Notifications are already on for five phones. Turn them off on one of them first.");
  const mine = await prisma.pushSubscription.findFirst({ where: { endpoint, userId: user.id }, select: { id: true } });
  if (!mine) {
    // A phone that changed hands stops alerting the person before.
    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: { userId: user.id, endpoint },
      update: { userId: user.id, lastSentAt: null, lastKind: null },
    });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getSessionMember();
  if (!user?.candidate) return fail(401, "Unauthorized");
  const { endpoint } = await readJson(req);
  if (typeof endpoint === "string") await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
  return NextResponse.json({ ok: true });
}
