import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { plainError, profileCopies } from "../src/lib/admin-rules";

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

test("admin rules answer in plain words", () => {
  const result = z.object({ fullName: z.string().min(2) }).safeParse({ fullName: "A" }, { error: plainError });
  assert.equal(result.error?.issues[0].message, "The full name needs at least 2 characters.");
});
