import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getSessionMember } from "@/lib/auth";
import { serverKey } from "@/lib/push";

export const runtime = "nodejs";

/** The public key the browser needs to subscribe. */
export async function GET() {
  const user = await getSessionMember();
  if (!user?.candidate) return fail(401, "Unauthorized");
  return NextResponse.json({ publicKey: (await serverKey()).publicKey });
}
