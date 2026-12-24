import test from "node:test";
import assert from "node:assert/strict";
import { echoDate, NOT_A_DATE, partsOf, readDate } from "../src/lib/date-of-birth";

test("three boxes make a date only when it is real", () => {
  assert.deepEqual(readDate({ day: "14", month: "3", year: "1996" }), { iso: "1996-03-14", error: "" });
  assert.equal(readDate({ day: "29", month: "2", year: "1996" }).iso, "1996-02-29");
  assert.equal(readDate({ day: "29", month: "2", year: "1997" }).error, NOT_A_DATE);
  assert.equal(readDate({ day: "14", month: "13", year: "1996" }).error, NOT_A_DATE);
  assert.equal(readDate({ day: "14", month: "", year: "1996" }).error, NOT_A_DATE);
  assert.equal(readDate({ day: "14", month: "3", year: "96" }).error, "Enter the year as four digits, for example 1996.");
  assert.equal(readDate({ day: "", month: "", year: "" }).error, "Enter the date of birth.");
});

test("a stored date fills the boxes and is echoed in words", () => {
  assert.deepEqual(partsOf("1996-03-04"), { day: "4", month: "3", year: "1996" });
  assert.equal(echoDate("1996-03-14", 30), "14 March 1996. Age 30.");
});
