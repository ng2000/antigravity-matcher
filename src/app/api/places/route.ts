import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { searchPlaces, searchWorld } from "@/lib/places";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Town search for the city and birth place boxes. Rows from outside the list have no id. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  const limited = await rateLimit(`places:${user.id}`, 120, 600);
  if (limited) return limited;

  const params = new URL(req.url).searchParams;
  const q = (params.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ places: [] });

  const world = params.get("world") === "1";
  const listed = searchPlaces(q, 8);
  const outside = world || (q.length >= 3 && listed.length < 3) ? await searchWorld(q) : [];
  return NextResponse.json({ places: [...listed, ...outside] });
}
