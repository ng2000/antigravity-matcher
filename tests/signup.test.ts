import test from "node:test";
import assert from "node:assert/strict";
import { allowedStep, EMPTY_ANSWERS, emailSuggestion, profileOf, signUpErrors, type SignUpAnswers } from "../src/lib/signup";

const answers = (patch: Partial<SignUpAnswers>): SignUpAnswers => ({ ...EMPTY_ANSWERS, ...patch });
const born = (years: number) => ({ day: "1", month: "1", year: String(new Date().getFullYear() - years) });

test("son, daughter, brother and sister say bride or groom", () => {
  assert.deepEqual(profileOf(answers({ who: "daughter", gender: "Male" })), { managedByLabel: "Parent", gender: "Female", fullName: "" });
  assert.equal(profileOf(answers({ who: "brother" })).gender, "Male");
  assert.deepEqual(signUpErrors("who", answers({ who: "son" })), {});
  for (const who of ["self", "relative", "friend"]) assert.equal(signUpErrors("who", answers({ who })).gender, "Select bride or groom.");
  assert.equal(signUpErrors("who", answers({})).who, "Select who this profile is for.");
});

test("the legal age is checked for bride and groom", () => {
  const at = (who: string, years: number) => signUpErrors("name", answers({ who, fullName: "Asha Rao", date: born(years) })).dateOfBirth;
  assert.equal(at("son", 20), "Grooms must be 21 or older. Check the year of birth.");
  assert.equal(at("daughter", 20), undefined);
  assert.equal(at("daughter", 17), "Brides must be 18 or older. Check the year of birth.");
  assert.equal(at("daughter", 95), "Check the year of birth.");
});

test("a relative gives their own name, and the password has both limits", () => {
  const a = answers({ who: "daughter", email: "a@example.com", terms: true });
  assert.deepEqual(signUpErrors("signin", a, "long enough"), { accountName: "Enter your own name." });
  assert.equal(signUpErrors("signin", a, "short").password, "Use a password of 8 characters or more.");
  assert.equal(signUpErrors("signin", a, "x".repeat(73)).password, "Use 72 characters or fewer for the password.");
});

test("an address ahead of the answers goes to the first screen with one missing", () => {
  assert.equal(allowedStep("signin", answers({})), "who");
  assert.equal(allowedStep("signin", answers({ who: "son" })), "name");
  assert.equal(allowedStep("signin", answers({ who: "son", fullName: "Rohan Rao", date: born(30) })), "signin");
  assert.equal(allowedStep("nonsense", answers({ who: "son" })), "who");
});

test("mistyped email domains are offered a fix", () => {
  assert.equal(emailSuggestion("asha@gmial.com"), "asha@gmail.com");
  for (const slip of ["gmai", "gamil", "gmal", "gnail"]) assert.equal(emailSuggestion(`a@${slip}.com`), "a@gmail.com");
  assert.equal(emailSuggestion("a@yaho.co.in"), "a@yahoo.co.in");
  assert.equal(emailSuggestion("a@hotmial.com"), "a@hotmail.com");
  assert.equal(emailSuggestion("a@outlok.com"), "a@outlook.com");
  assert.equal(emailSuggestion("a@redifmail.com"), "a@rediffmail.com");
  for (const end of ["con", "cmo", "comm", "co"]) assert.equal(emailSuggestion(`a@gmail.${end}`), "a@gmail.com");
  for (const fine of ["a@gmail.com", "a@yahoo.co.in", "a@example.co", "a@gmail", ""]) assert.equal(emailSuggestion(fine), "");
});
