import { NextResponse, type NextRequest } from "next/server";

/** Rejects state-changing API calls that originate from another site. */
export function proxy(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return NextResponse.next();
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  let sameOrigin = true;
  if (origin) {
    try {
      sameOrigin = new URL(origin).host === host;
    } catch {
      sameOrigin = false;
    }
  } else if (req.headers.get("sec-fetch-site") === "cross-site") {
    sameOrigin = false;
  }
  return sameOrigin
    ? NextResponse.next()
    : NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
}

export const config = { matcher: "/api/:path*" };
