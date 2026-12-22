import { existsSync, readFileSync } from "node:fs";

const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

function readDatabaseUrl(filePath: string): string | undefined {
  if (!existsSync(filePath)) return undefined;

  const line = readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .find((entry) => /^\s*DATABASE_URL\s*=/.test(entry));
  if (!line) return undefined;

  let value = line.slice(line.indexOf("=") + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value || undefined;
}

export function assertLocalDatabase(): void {
  const databaseUrl =
    process.env.DATABASE_URL ??
    readDatabaseUrl(".env.local") ??
    readDatabaseUrl(".env");

  let host = "";
  try {
    host = databaseUrl ? new URL(databaseUrl).hostname.toLowerCase() : "";
  } catch {
    throw new Error("Unable to verify DATABASE_URL; demo setup requires a local database.");
  }

  if (process.env.NODE_ENV === "production" || !localHosts.has(host)) {
    throw new Error("Demo setup is restricted to a local database.");
  }
}
