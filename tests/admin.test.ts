import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { profileCopies } from "../src/lib/admin-rules";
import { plainError } from "../src/lib/field-errors";

const account = { email: "a@example.com", phone: "98765 43210" };
const change = { fullName: "New Name", email: "B@example.com", phone: "91234 56789" };

test("account changes reach the profile only where it still matched", () => {
  assert.deepEqual(profileCopies(account, change, { managedByLabel: "Self", contactEmail: "A@example.com", contactPhone: "+919876543210" }), {
    fullName: "New Name",
    contactEmail: "b@example.com",
    contactPhone: "+919123456789",
  });
  assert.deepEqual(profileCopies(account, change, { managedByLabel: "Parent", contactEmail: "c@example.com", contactPhone: "+919000000000" }), {});
});

test("an over-long report note is refused in plain words", () => {
  const result = z.object({ resolutionNote: z.string().max(500) }).safeParse({ resolutionNote: "x".repeat(501) }, { error: plainError });
  assert.equal(result.error?.issues[0].message, "Keep the note to 500 characters or fewer.");
});
