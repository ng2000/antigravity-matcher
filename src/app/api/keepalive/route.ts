import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Called four times a day by the schedule in vercel.json so the free database always
 * has recent activity and is never paused. Returns nothing about members.
 */
export async function GET() {
  // The limiter writes one row, so even a refused call still counts as database activity.
  const limited = await rateLimit("keepalive", 30, 3600);
  if (limited) return limited;

  await prisma.$queryRaw`SELECT 1`;
  await prisma.$queryRaw`SELECT count(*)::int AS "n" FROM "RateLimit"`;

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
