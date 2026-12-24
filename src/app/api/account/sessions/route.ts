import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { destroyOtherSessions, getCurrentUser } from "@/lib/auth";
import { forgetPhones } from "@/lib/push-alert";

export const runtime = "nodejs";

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  await destroyOtherSessions(user.id);
  await forgetPhones(user.id, (await readJson(req)).endpoint);
  return NextResponse.json({ ok: true });
}
