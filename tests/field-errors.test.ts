import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { plainError } from "../src/lib/field-errors";

const schema = z.object({
  city: z.string().min(1).optional(),
  fullName: z.string().min(2, "Own message.").optional(),
  hobbies: z.array(z.string().max(50)).max(2).optional(),
  candidate: z.object({ profession: z.string().min(1) }).optional(),
});
const message = (body: unknown) => schema.safeParse(body, { error: plainError }).error?.issues[0].message;

test("a refused answer gets a plain message for its field", () => {
  assert.equal(message({ city: "" }), "Enter a city.");
  assert.equal(message({ candidate: { profession: "" } }), "Enter a profession.");
});

test("a message written on the rule wins", () => {
  assert.equal(message({ fullName: "a" }), "Own message.");
});

test("interests say which limit was passed", () => {
  assert.equal(message({ hobbies: ["x".repeat(51)] }), "Keep each interest under 50 characters.");
  assert.equal(message({ hobbies: ["a", "b", "c"] }), "Add up to 30 interests.");
});
