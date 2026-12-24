import { NextResponse } from "next/server";

/** Parses a JSON object body; malformed or non-object bodies become `{}` and fail schema validation. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

/** `extra` tells a form which control, and which step, the message belongs to. */
export function fail(status: number, error: string, headers?: HeadersInit, extra?: { field?: string; step?: string; support?: boolean }) {
  return NextResponse.json({ error, ...extra }, { status, headers });
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
