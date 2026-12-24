import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { withoutCoordinates } from "@/lib/privacy";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      candidate: user.candidate && withoutCoordinates(user.candidate),
      bureau: user.bureau,
    },
  });
}
