import assert from "node:assert/strict";
import { test } from "node:test";
import { loginAddress, safeNext } from "../src/lib/next-path";
import { profilePhone, supportSchema } from "../src/lib/support";

test("sign-in returns only to a workspace", () => {
  for (const ok of ["/dashboard", "/dashboard?tab=chats", "/bureau", "/admin?tab=requests"]) assert.equal(safeNext(ok), ok);
  for (const bad of ["//evil.example", "https://evil.example/dashboard", "/dashboardx", "/login", "/\\evil.example", "", undefined, 5]) assert.equal(safeNext(bad), "");
  assert.equal(loginAddress("/dashboard", { tab: "chats" }), "/login?next=%2Fdashboard%3Ftab%3Dchats");
  assert.equal(loginAddress("/admin"), "/login?next=%2Fadmin");
});

test("a support request needs its details", () => {
  assert.ok(supportSchema.safeParse({ kind: "PASSWORD_RESET", email: "A@Example.com", dateOfBirth: "1996-02-29" }).success);
  assert.equal(supportSchema.safeParse({ kind: "PASSWORD_RESET", email: "a@example.com" }).success, false);
  assert.ok(supportSchema.safeParse({ kind: "CONTACT", name: "Asha", phone: "98765 43210", message: "Hello" }).success);
  assert.equal(supportSchema.safeParse({ kind: "CONTACT", name: "Asha", message: "Hello" }).success, false);
  assert.equal(supportSchema.safeParse({ kind: "CONTACT", name: "Asha", email: "a@example.com", message: "x".repeat(2001) }).success, false);
});

test("only a real number on the profile can be called", () => {
  assert.equal(profilePhone("+919876543210"), "+919876543210");
  for (const none of ["", "  ", "Not provided", null, undefined]) assert.equal(profilePhone(none), "");
});
