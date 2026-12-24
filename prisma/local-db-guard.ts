import { existsSync, readFileSync } from "node:fs";

const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function readFromFile(filePath: string, name: string): string | undefined {
  if (!existsSync(filePath)) return undefined;

  const line = readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .find((entry) => new RegExp(`^\\s*(export\\s+)?${name}\\s*=`).test(entry));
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

function isLocal(address: string): boolean {
  try {
    return localHosts.has(new URL(address).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Stops demo setup unless every database address it could use is on this computer. Prisma creates
 * tables through DIRECT_URL and the app reads DATABASE_URL, so both are checked. A shell value wins
 * over the files. Without one, both files are checked, because Prisma reads only .env.
 */
export function assertLocalDatabase(): void {
  if (process.env.NODE_ENV === "production") throw new Error("Demo setup is restricted to a local database.");
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    const shell = process.env[name];
    const found = shell ? [shell] : [readFromFile(".env.local", name), readFromFile(".env", name)].filter((v): v is string => Boolean(v));
    if (found.length === 0) throw new Error(`Set ${name} to a local database first.`);
    if (!found.every(isLocal)) throw new Error(`Demo setup is restricted to a local database, and ${name} points somewhere else.`);
  }
}
