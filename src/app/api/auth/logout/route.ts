import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { destroySession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: Request) {
  // This phone's alerts stop with the sign-out, even if the session has already ended.
  const { endpoint } = await readJson(req);
  if (typeof endpoint === "string") await prisma.pushSubscription.deleteMany({ where: { endpoint } });
  await destroySession();
  return NextResponse.json({ ok: true });
}
