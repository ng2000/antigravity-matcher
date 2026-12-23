import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { destroyOtherSessions, getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  await destroyOtherSessions(user.id);
  return NextResponse.json({ ok: true });
}
