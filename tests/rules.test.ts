import assert from "node:assert/strict";
import { test } from "node:test";
import { activeInterest, canTransition, decideSend, strongestInterest } from "../src/lib/interest-rules";
import { calcAge, createMatchScorer } from "../src/lib/matching";
import { sanitizeCandidateForViewer } from "../src/lib/privacy";
import { ageProblem, dateSchema, newProfileCode } from "../src/lib/profile-rules";

const bornYearsAgo = (years: number, dayShift = 0) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() + dayShift);
  return d.toISOString().slice(0, 10);
};

test("legal age: 21 for men, 18 for women, counted to the day", () => {
  assert.equal(ageProblem(bornYearsAgo(18, -1), "Female"), null);
  assert.ok(ageProblem(bornYearsAgo(18, 2), "Female"));
  assert.ok(ageProblem(bornYearsAgo(20), "Male"));
  assert.equal(ageProblem(bornYearsAgo(21, -1), "Male"), null);
  assert.equal(calcAge(bornYearsAgo(30, -1)), 30);
});

test("dates must exist and be in the past", () => {
  assert.equal(dateSchema.safeParse("2001-02-30").success, false);
  assert.equal(dateSchema.safeParse("3001-01-01").success, false);
  assert.equal(dateSchema.safeParse("1996-02-29").success, true);
});

test("sending an interest", () => {
  const row = (status: string, from: string) => ({ id: `${from}-${status}`, status, fromCandidateId: from });
  assert.deepEqual(decideSend([], "me"), { kind: "create" });
  assert.equal(decideSend([row("ACCEPTED", "me")], "me").kind, "unchanged", "an accepted match is never reset");
  assert.deepEqual(decideSend([row("PENDING", "them")], "me"), { kind: "accept", id: "them-PENDING" });
  assert.equal(decideSend([row("DECLINED", "me")], "me").kind, "refused", "a decline can't be retried");
  assert.equal(decideSend([row("WITHDRAWN", "me")], "me").kind, "reopen");
});

test("only the right side can change an interest", () => {
  assert.equal(canTransition("PENDING", "ACCEPTED", "sender"), false);
  assert.equal(canTransition("PENDING", "ACCEPTED", "recipient"), true);
  assert.equal(canTransition("WITHDRAWN", "ACCEPTED", "recipient"), false);
  assert.equal(canTransition("ACCEPTED", "WITHDRAWN", "sender"), true);
  assert.equal(canTransition("ACCEPTED", "DECLINED", "recipient"), true);
  assert.equal(strongestInterest([{ status: "DECLINED" }, { status: "ACCEPTED" }])?.status, "ACCEPTED");
  assert.equal(activeInterest([{ status: "WITHDRAWN" }]), null);
  assert.equal(activeInterest([{ status: "WITHDRAWN" }, { status: "PENDING" }])?.status, "PENDING");
});

const person = { id: "p1", gender: "Female", dateOfBirth: bornYearsAgo(27, -1), heightCm: 163, maritalStatus: "Never Married", religion: "Jain", community: "Marwari", city: "Pune", education: "MBA / PGDM", diet: "Jain", annualIncomeLakhs: 12 };
const open = { gender: "Female", minAge: 24, maxAge: 30, minHeightCm: 140, maxHeightCm: 200, minIncomeLakhs: 0, religions: "[]", communities: "[]", cities: "[]", maritalStatuses: "[]", educations: "[]", diets: "[]", mustHaveReligion: false, mustHaveLocation: false };

test("matching follows the member's own preferences", () => {
  const fits = createMatchScorer({ ...open, religions: '["Jain"]', cities: '["Pune"]' })(person);
  const differs = createMatchScorer({ ...open, religions: '["Sikh"]', cities: '["Delhi NCR"]' })(person);
  assert.ok(fits.score > differs.score);
  assert.ok(fits.criteria.every((c) => c.met));
  assert.equal(createMatchScorer({ ...open, religions: '["Sikh"]', mustHaveReligion: true })(person).passedMustHaves, false);
  assert.ok(!createMatchScorer(open)(person).criteria.some((c) => c.key === "religion"), "unstated preferences aren't scored");
});

test("private details stay private until a match", () => {
  const profile = { id: "a", dateOfBirth: "1998-04-02", managedByBureauId: null, hideContactInfo: true, contactPhone: "123", contactEmail: "a@b.c" };
  const seen = (viewerRole: string, hasMutualMatch = false, over = {}) =>
    sanitizeCandidateForViewer({ ...profile, ...over }, { viewerRole, viewerCandidateId: "x", viewerBureauId: "b", hasMutualMatch });
  for (const viewer of ["USER", "BUREAU"]) {
    const v = seen(viewer);
    assert.deepEqual([v.contactPhone, v.contactEmail, v.dateOfBirth, v.contactUnlocked], [null, null, "", false]);
  }
  assert.equal(seen("USER", true).contactPhone, "123");
  assert.equal(seen("USER", false, { hideContactInfo: false }).dateOfBirth, "", "a public phone doesn't expose the birth date");
  assert.equal(seen("BUREAU", false, { managedByBureauId: "b" }).contactPhone, "123");
});

test("profile codes don't repeat", () => {
  assert.equal(new Set(Array.from({ length: 2000 }, newProfileCode)).size, 2000);
});
