import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = typeof __dirname === "string" ? join(__dirname, "..") : process.cwd();
const folder = join(root, "prisma", "migrations");

// On Supabase a table without row level security can be read through the REST interface, and
// `prisma migrate diff` does not look at it.
test("every table created by a migration has row level security", () => {
  const sql = readdirSync(folder)
    .map((name) => join(folder, name, "migration.sql"))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, "utf8").replace(/--.*$/gm, ""))
    .join("\n");
  const names = (pattern: RegExp) => [...sql.matchAll(pattern)].map((match) => match[1]);
  const created = names(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(?:"?public"?\.)?"?(\w+)"?/gi);
  const secured = new Set(names(/ALTER TABLE\s+(?:IF EXISTS\s+)?(?:"?public"?\.)?"?(\w+)"?\s+ENABLE ROW LEVEL SECURITY/gi));
  assert.ok(created.includes("SupportRequest"));
  assert.deepEqual(created.filter((name) => !secured.has(name)), []);
});
