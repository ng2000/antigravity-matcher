import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/api";

/**
 * Fixed-window limiter stored in Postgres so every serverless instance shares it.
 * Returns a 429 response when the limit is exceeded, otherwise null.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, message?: string) {
  const rows = await prisma.$queryRaw<{ count: number; wait: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'utc') + ${windowSeconds}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'utc') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'utc') THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count", CEIL(EXTRACT(EPOCH FROM ("resetAt" - (now() AT TIME ZONE 'utc'))))::int AS "wait"`;

  if (Math.random() < 0.01) {
    await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < (now() AT TIME ZONE 'utc') - interval '1 day'`.catch(() => 0);
  }

  const row = rows[0];
  if (!row || row.count <= limit) return null;
  const minutes = Math.max(1, Math.ceil(row.wait / 60));
  return fail(
    429,
    message ?? `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    { "Retry-After": String(Math.max(1, row.wait)) }
  );
}
