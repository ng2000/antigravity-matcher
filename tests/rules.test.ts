import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { normaliseBirth } from "../src/lib/birth";
import { citiesMatching, sameCity } from "../src/lib/constants";
import { ownContact, withBureauContact } from "../src/lib/client-contact";
import { PUBLIC_PROFILE } from "../src/lib/visibility";
import { activeInterest, canTransition, decideSend, strongestInterest } from "../src/lib/interest-rules";
import { calcAge, createMatchScorer } from "../src/lib/matching";
import { formatPhone, normalisePhone, PHONE_MESSAGE, whatsappDigits } from "../src/lib/phone";
import { gunaBetween } from "../src/lib/horoscope-fill";
import { locationChanges } from "../src/lib/places";
import { contactPersonFor, sanitizeCandidateForViewer } from "../src/lib/privacy";
import { ageProblem, dateSchema, needsReviewAgain, newProfileCode, profileFields, refuseLoosening, reviewChanges, reviewNotice, storedBlanks } from "../src/lib/profile-rules";
import { deletionRecords, readEvidence, toEvidence } from "../src/lib/report-records";

const root = typeof __dirname === "string" ? join(__dirname, "..") : process.cwd();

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
  // The wording names brides and grooms and says what to check.
  assert.equal(ageProblem(bornYearsAgo(18, 2), "Female"), "Brides must be 18 or older. Check the year of birth.");
  assert.equal(ageProblem(bornYearsAgo(20), "Male"), "Grooms must be 21 or older. Check the year of birth.");
  assert.equal(ageProblem(bornYearsAgo(95), "Female"), "Check the year of birth.");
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
  // Undo of a decline is the recipient's alone.
  assert.equal(canTransition("DECLINED", "PENDING", "recipient"), true);
  assert.equal(canTransition("DECLINED", "PENDING", "sender"), false);
  assert.equal(canTransition("WITHDRAWN", "PENDING", "recipient"), false);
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

// Every preference stated, so each criterion is there to be left out.
const stated = { ...open, minHeightCm: 155, maxHeightCm: 175, religions: '["Jain"]', communities: '["Marwari"]', cities: '["Pune"]', maritalStatuses: '["Never Married"]', educations: '["MBA"]', diets: '["Jain"]' };

test("a value the profile has not answered is never scored or printed", () => {
  const complete = createMatchScorer(stated)(person);
  assert.deepEqual(complete.criteria.map((c) => c.key), ["age", "height", "religion", "community", "city", "marital", "education", "diet"]);
  assert.ok(complete.criteria.every((c) => c.met));
  assert.equal(complete.score, 100);

  const blanks: [string, Partial<typeof person>, Partial<typeof stated>][] = [
    ["height", { heightCm: 0 }, { minHeightCm: 140, maxHeightCm: 200 }],
    ["marital", { maritalStatus: "" }, { maritalStatuses: "[]" }],
    ["diet", { diet: "" }, { diets: "[]" }],
    ["religion", { religion: "" }, { religions: "[]" }],
    ["education", { education: "" }, { educations: "[]" }],
    ["city", { city: "" }, { cities: "[]" }],
    ["community", { community: "" }, { communities: "[]" }],
    ["community", { community: "Prefer not to say" }, { communities: "[]" }],
  ];
  for (const [key, blank, unstated] of blanks) {
    const someone = { ...person, ...blank };
    const result = createMatchScorer(stated)(someone);
    assert.ok(!result.criteria.some((c) => c.key === key), `${key} is left out, not missed`);
    assert.equal(result.criteria.length, complete.criteria.length - 1);
    // Exactly as if the member had never stated that preference: the blank costs nothing.
    assert.equal(result.score, createMatchScorer({ ...stated, ...unstated })(someone).score, `${key}: no change to the score`);
    assert.equal(result.score, 100);
    const printed = [...result.criteria.map((c) => c.value), ...result.reasons];
    assert.ok(printed.every((value) => value.trim() !== ""), "no empty value");
    for (const never of ["0'0", "Prefer not to say", "-1"]) assert.ok(!printed.join(" | ").includes(never), `${never} in ${printed.join(" | ")}`);
  }

  // A blank is not a miss either: the essential flags look only at what was answered.
  const strict = createMatchScorer({ ...stated, religions: '["Sikh"]', mustHaveReligion: true });
  assert.equal(strict(person).passedMustHaves, false);
  assert.equal(strict({ ...person, religion: "" }).passedMustHaves, true);

  // A new profile with nothing answered shows only its age.
  const empty = { ...person, heightCm: 0, maritalStatus: "", religion: "", community: "", city: "", education: "", diet: "", annualIncomeLakhs: 0 };
  assert.deepEqual(createMatchScorer(stated)(empty).criteria.map((c) => c.key), ["age"]);
  // Stored values keep their spelling; what is printed is in sentence case.
  const printedValues = createMatchScorer({ ...open, maritalStatuses: '["Never Married"]', diets: '["Non-Vegetarian"]' })({ ...person, diet: "Non-Vegetarian" }).criteria.map((c) => c.value);
  assert.deepEqual(printedValues.slice(1), ["Never married", "Non-vegetarian"]);
});

test("a height range of 140 to 200 or wider is not a preference", () => {
  const heights = (minHeightCm: number, maxHeightCm: number) => createMatchScorer({ ...open, minHeightCm, maxHeightCm })(person).criteria.filter((c) => c.key === "height");
  assert.deepEqual(heights(140, 200), []);
  assert.deepEqual(heights(137, 218), [], "the bureau brief's full range");
  assert.deepEqual(heights(150, 200), [{ key: "height", label: "Height", value: "5'4\"", met: true }]);
  assert.equal(heights(140, 160)[0]?.met, false);
  // With nothing but an open range, only the age is left, so a card has no "Fits 1 of 1" to show.
  assert.deepEqual(createMatchScorer(open)(person).criteria.map((c) => c.key), ["age"]);
});

test("cities: metro areas, people abroad and the same state", () => {
  assert.equal(sameCity("Delhi NCR", "Noida"), true);
  assert.equal(sameCity("Goa", "Madgaon"), true);
  assert.equal(sameCity("Mumbai", "Thane"), true);
  assert.equal(sameCity("Mumbai", "Navi Mumbai"), true);
  assert.equal(sameCity("delhi ncr", " gurugram "), true, "case and spaces are ignored");
  assert.equal(sameCity("Noida", "Delhi NCR"), true, "older profiles in Noida are stored as Delhi NCR");
  assert.equal(sameCity("Noida", "Gurugram"), false, "two towns of one area are still two cities");
  assert.equal(sameCity("Pune", "Mumbai"), false);
  assert.equal(sameCity("Pune", ""), false);
  assert.deepEqual(citiesMatching("Delhi NCR"), ["Delhi NCR", "Delhi", "New Delhi", "Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad"]);
  assert.deepEqual(citiesMatching("Mumbai"), ["Mumbai", "Navi Mumbai", "Thane"]);
  assert.deepEqual(citiesMatching("Goa"), ["Goa", "Panjim", "Madgaon", "Mormugao", "Mapusa", "Ponda", "Vasco da Gama"]);
  assert.deepEqual(citiesMatching("Thane"), ["Thane", "Mumbai"]);
  assert.deepEqual(citiesMatching("Pune"), ["Pune"]);
  assert.deepEqual(citiesMatching(""), []);

  const city = (cities: string[], someone: Partial<typeof person> & { state?: string; country?: string }, mustHaveLocation = false, options = {}) => {
    const result = createMatchScorer({ ...open, cities: JSON.stringify(cities), mustHaveLocation }, options)({ ...person, ...someone });
    return { ...result.criteria.find((c) => c.key === "city"), score: result.score, passed: result.passedMustHaves };
  };
  assert.equal(city(["Delhi NCR"], { city: "Noida" }).met, true);
  assert.equal(city(["Goa"], { city: "Madgaon" }, true).passed, true);

  // A member living in Salem, Oregon is not counted as living in Salem, Tamil Nadu.
  const abroad = city(["Salem"], { city: "Salem", country: "United States" }, true);
  assert.deepEqual([abroad.met, abroad.value, abroad.passed], [false, "Salem, United States", false]);
  assert.equal(city(["Salem"], { city: "Salem", country: "India" }, true).met, true);
  assert.equal(city(["Salem"], { city: "Salem" }).met, true, "a missing country means India");

  // A city in the same state as a preferred one: half credit for ranking, shown as not met.
  const stateOf = (name: string) => ({ Mumbai: "Maharashtra", Satara: "Maharashtra", Jaipur: "Rajasthan" } as Record<string, string>)[name];
  const near = city(["Mumbai"], { city: "Satara" }, false, { stateOf });
  const far = city(["Mumbai"], { city: "Jaipur" }, false, { stateOf });
  const there = city(["Mumbai"], { city: "Mumbai" }, false, { stateOf });
  assert.deepEqual([there.met, near.met, far.met], [true, false, false]);
  assert.ok(there.score > near.score && near.score > far.score, `${there.score} > ${near.score} > ${far.score}`);
  assert.equal(city(["Mumbai"], { city: "Satara" }, true, { stateOf }).passed, false, "the same state does not satisfy an essential city");
  // The profile's own state is used when it is known, and the app's city list when no resolver is given.
  assert.equal(city(["Mumbai"], { city: "Karad", state: "Maharashtra" }).score, near.score);
  assert.equal(city(["Mumbai"], { city: "Nashik" }).score, near.score);
  assert.equal(city(["Mumbai"], { city: "Karad" }).score, far.score, "a town nobody can place earns nothing");
});

test("phone numbers are stored one way and shown one way", () => {
  for (const typed of ["98765 43210", "09876543210", "+91 98765 43210", "+91-98765-43210", "(98765) 43210", "9876.543.210", "+91 098765 43210"]) {
    assert.equal(normalisePhone(typed), "+919876543210", typed);
  }
  assert.equal(normalisePhone("+971 50 123 4567"), "+971501234567");
  assert.equal(normalisePhone("+1 (415) 555-2671"), "+14155552671");
  for (const bad of ["12345", "", "   ", "abcdefghij", "98765 4321", "919876543210", "00971501234567", "+1234567", "+1234567890123456", "98765 43210 x", null, undefined]) {
    assert.equal(normalisePhone(bad), null, String(bad));
  }
  assert.equal(PHONE_MESSAGE, "Enter a 10 digit mobile number, or add the country code, for example +971 50 123 4567.");

  assert.equal(formatPhone("+919876543210"), "+91 98765 43210");
  assert.equal(formatPhone("98765-43210"), "+91 98765 43210", "a number stored before this rule is tidied when shown");
  assert.equal(formatPhone("+971501234567"), "+971501234567");
  assert.equal(formatPhone(" 12345 "), "12345", "what cannot be read is shown as stored");
  assert.equal(formatPhone(null), "");

  assert.equal(`https://wa.me/${whatsappDigits("98765 43210")}`, "https://wa.me/919876543210");
  assert.equal(whatsappDigits("+971 50 123 4567"), "971501234567");
  assert.equal(whatsappDigits("12345"), null, "no country code can be worked out, so no link");
  assert.equal(whatsappDigits(null), null);
});

test("birth answers: a new date resets a narrowing, and an answer never becomes empty", () => {
  type Stored = Parameters<typeof normaliseBirth>[0];
  type Sent = Parameters<typeof normaliseBirth>[1];
  const data = (current: Stored, patch: Sent) => {
    const result = normaliseBirth(current, patch);
    if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
    return result.data;
  };
  const refused = (current: Stored, patch: Sent) => {
    const result = normaliseBirth(current, patch);
    if (result.ok) throw new Error(`accepted: ${JSON.stringify(result)}`);
    return [result.field, result.message];
  };
  const rough = { dateOfBirth: "1996-03-14", birthTimeStatus: "ROUGH", birthTime: null, birthTimeBand: "04:00-05:39" };
  const starChosen = { dateOfBirth: "1996-03-14", birthTimeStatus: "UNKNOWN", birthTime: null, birthTimeBand: "05:41-24:00" };
  const exact = { dateOfBirth: "1996-03-14", birthTimeStatus: "EXACT", birthTime: "06:45", birthTimeBand: null };
  const notAsked = { dateOfBirth: "1996-03-14", birthTimeStatus: null, birthTime: null, birthTimeBand: null };

  // The Moon's changes belong to the old date: a rough time goes back to its named part, and a
  // time that is not known loses the part chosen from the birth star question.
  assert.deepEqual(data(rough, { dateOfBirth: "1996-03-15" }), { birthTimeBand: "04:00-08:00" });
  assert.deepEqual(data(starChosen, { dateOfBirth: "1996-03-15" }), { birthTimeBand: null });
  assert.deepEqual(data(rough, { dateOfBirth: "1996-03-14" }), {}, "the same date changes nothing");
  assert.deepEqual(data(exact, { dateOfBirth: "1996-03-15" }), {});
  assert.deepEqual(data({ ...rough, birthTimeBand: "04:00-08:00" }, { dateOfBirth: "1996-03-15" }), {}, "a named part has nothing to reset");
  assert.deepEqual(data(rough, { dateOfBirth: "1996-03-15", birthTimeStatus: "ROUGH", birthTimeBand: "05:41-08:00" }), { birthTimeStatus: "ROUGH", birthTime: null, birthTimeBand: "04:00-08:00" });

  // Saving another field keeps a narrowing, and so does sending its named part again. Another part replaces it.
  assert.deepEqual(data(rough, {}), {});
  assert.deepEqual(data(rough, { birthPlace: "Sangli, Maharashtra" }), {});
  assert.equal(data(rough, { birthTimeStatus: "ROUGH", birthTimeBand: "04:00-08:00" }).birthTimeBand, "04:00-05:39");
  assert.equal(data(rough, { birthTimeBand: "05:41-08:00" }).birthTimeBand, "05:41-08:00");
  assert.equal(data(rough, { birthTimeStatus: "ROUGH", birthTimeBand: "08:00-12:00" }).birthTimeBand, "08:00-12:00");

  // Older callers send only a time. Clearing the time of an exact profile means "I do not know it".
  assert.deepEqual(data(exact, { birthTime: null }), { birthTimeStatus: "UNKNOWN", birthTime: null, birthTimeBand: null });
  assert.deepEqual(data(notAsked, { birthTime: "10:30" }), { birthTimeStatus: "EXACT", birthTime: "10:30", birthTimeBand: null });
  assert.deepEqual(data(rough, { birthTime: "10:30" }), { birthTimeStatus: "EXACT", birthTime: "10:30", birthTimeBand: null });
  assert.deepEqual(data(notAsked, { birthTime: null }), { birthTime: null }, "nobody who was never asked is marked as not knowing");
  assert.equal(data(starChosen, { birthTime: null }).birthTimeStatus, "UNKNOWN");
  assert.equal(data(starChosen, { birthTime: null }).birthTimeBand, "05:41-24:00");
  for (const stored of [exact, rough, starChosen, { ...notAsked, birthTimeStatus: "NOT_USED" }]) {
    for (const patch of [{ birthTime: null }, { birthTimeBand: null }, { birthPlace: null }, { dateOfBirth: "1990-01-01" }]) {
      const result = normaliseBirth(stored, patch);
      if (result.ok && "birthTimeStatus" in result.data) assert.ok(result.data.birthTimeStatus, `the answer became empty: ${JSON.stringify([stored, patch])}`);
    }
  }
  assert.deepEqual(refused(exact, { birthTimeStatus: null }), ["birthTimeStatus", "Select one of the answers."]);

  // The four answers.
  assert.deepEqual(data(notAsked, { birthTimeStatus: "EXACT", birthTime: "06:45" }), { birthTimeStatus: "EXACT", birthTime: "06:45", birthTimeBand: null });
  assert.deepEqual(refused(notAsked, { birthTimeStatus: "EXACT" }), ["birthTime", "Enter the hour and minute, for example 6 and 45."]);
  assert.deepEqual(refused(notAsked, { birthTimeStatus: "EXACT", birthTime: "25:99" }), ["birthTime", "Enter the hour and minute, for example 6 and 45."]);
  assert.deepEqual(data(exact, { birthTimeStatus: "ROUGH", birthTimeBand: "20:00-24:00" }), { birthTimeStatus: "ROUGH", birthTime: null, birthTimeBand: "20:00-24:00" });
  assert.deepEqual(refused(exact, { birthTimeStatus: "ROUGH" }), ["birthTimeBand", "Select the part of the day."]);
  assert.deepEqual(refused(exact, { birthTimeStatus: "ROUGH", birthTimeBand: "04:00-09:00" }), ["birthTimeBand", "Select the part of the day."], "four hours at most");
  assert.deepEqual(refused(starChosen, { birthTimeStatus: "ROUGH" }), ["birthTimeBand", "Select the part of the day."], "the part of another answer is not carried over");
  assert.deepEqual(data(rough, { birthTimeStatus: "UNKNOWN" }), { birthTimeStatus: "UNKNOWN", birthTime: null, birthTimeBand: null });
  assert.deepEqual(data(starChosen, { birthTimeStatus: "UNKNOWN" }), { birthTimeStatus: "UNKNOWN", birthTime: null, birthTimeBand: null }, "kept only when the request sends it");
  assert.equal(data(starChosen, { birthTimeStatus: "UNKNOWN", birthTimeBand: "05:41-24:00" }).birthTimeBand, "05:41-24:00");
  assert.equal(data({ ...starChosen, birthTimeBand: null }, { birthTimeBand: "00:00-05:39" }).birthTimeBand, "00:00-05:39");
  assert.deepEqual(data(starChosen, { birthPlace: "Pune, Maharashtra" }), {}, "another field keeps the chosen part");
  assert.deepEqual(data(exact, { birthTimeStatus: "NOT_USED", birthPlace: "Pune" }), {
    birthTimeStatus: "NOT_USED", birthTime: null, birthTimeBand: null, birthPlace: null, birthLat: null, birthLng: null, birthTz: null,
    rashi: null, nakshatra: null, manglik: null, shareHoroscope: false,
  });
  assert.ok(!("gotra" in data(exact, { birthTimeStatus: "NOT_USED" })), "the gotra is left as it is");
  assert.deepEqual(refused(notAsked, { birthTimeBand: "04:00-08:00" }), ["birthTimeStatus", "Select one of the answers."]);
});

test("the migration only adds, and never guesses an answer", () => {
  const sql = readFileSync(join(root, "prisma", "migrations", "20261227000000_profile_tiers_birth_details", "migration.sql"), "utf8");
  const statements = sql.replace(/--.*$/gm, "").split(";").map((statement) => statement.replace(/\s+/g, " ").trim()).filter(Boolean);
  // Nothing is removed, renamed or retyped, in the statements or anywhere else in the file.
  assert.doesNotMatch(sql, /\bDROP\b|\bRENAME\b|\bTRUNCATE\b|\bDELETE\b|ALTER\s+TYPE|\bTYPE\b|SET\s+DATA|SET\s+NOT\s+NULL/i);
  assert.ok(statements.every((statement) => /^(ALTER TABLE "CandidateProfile" (ADD|ALTER) COLUMN|UPDATE "CandidateProfile")/.test(statement)), statements.map((x) => x.slice(0, 40)).join(" | "));
  for (const column of ["birthTimeStatus", "birthTimeBand", "birthLat", "birthLng", "birthTz", "children", "detailsConfirmedAt"]) {
    assert.match(statements[0], new RegExp(`ADD COLUMN "${column}" (TEXT|DOUBLE PRECISION|TIMESTAMP\\(3\\))(,|$)`), `${column} is added as a nullable column`);
  }
  assert.doesNotMatch(statements[0], /NOT NULL|DEFAULT/);
  const defaults: [string, string][] = [["heightCm", "0"], ["maritalStatus", "''"], ["familyType", "''"], ["familyValues", "''"], ["siblingsCount", "-1"], ["diet", "''"], ["drinking", "''"], ["smoking", "''"], ["annualIncomeLakhs", "0"], ["visibleToBureaus", "false"], ["verificationStatus", "'PENDING'"], ["completionScore", "0"]];
  for (const [column, value] of defaults) assert.ok(statements[1].includes(`ALTER COLUMN "${column}" SET DEFAULT ${value}`), `${column} defaults to ${value}`);

  const updates = statements.filter((statement) => statement.startsWith("UPDATE"));
  assert.equal(updates.length, 3, "exactly three statements touch existing rows");
  assert.equal(statements.length, 5);

  // (1) Only a stored birth time answers the birth question. A stored place alone does not, and
  // nobody is marked as "time not known" on their behalf.
  assert.equal(updates[0], `UPDATE "CandidateProfile" SET "birthTimeStatus" = 'EXACT' WHERE "birthTime" IS NOT NULL`);
  assert.doesNotMatch(sql, /UNKNOWN/, "no statement sets UNKNOWN");
  assert.equal(updates.filter((statement) => statement.includes("birthTimeStatus")).length, 1);

  // (2) Bureau clients and demonstration rows are confirmed. A demonstration row is matched by
  // its exact code and its account email, never by a prefix: one real code in sixteen begins SUT-D.
  assert.doesNotMatch(sql, /LIKE\s+'SUT-D/i);
  assert.ok(updates[1].includes(`"profileCode" ~ '^SUT-D[0-9]{4}$'`));
  assert.ok(updates[1].includes(`LIKE '%@demo.sutra.example'`));
  assert.ok(updates[1].includes(`c."userId" IS NULL`));
  assert.match(updates[1], /^UPDATE "CandidateProfile" c SET "detailsConfirmedAt" = c\."createdAt" WHERE/);
  const demoCode = /^SUT-D[0-9]{4}$/;
  assert.ok(demoCode.test("SUT-D0042"));
  assert.ok(!demoCode.test("SUT-D3A91F0C"), "a real member whose code begins with SUT-D is still asked");
  assert.ok(Array.from({ length: 400 }, newProfileCode).every((code) => !demoCode.test(code)));

  // (3) Unfinished members only, and a value is blanked only where it still holds its old default.
  assert.ok(updates[2].endsWith(`WHERE "onboardedAt" IS NULL AND "userId" IS NOT NULL`));
  const sets = updates[2].slice(updates[2].indexOf(" SET ") + 5, updates[2].lastIndexOf(" WHERE ")).split(/, (?=")/);
  assert.deepEqual(sets.map((set) => /^"(\w+)" = /.exec(set)?.[1]), ["heightCm", "maritalStatus", "familyType", "familyValues", "siblingsCount", "diet", "drinking", "smoking", "visibleToBureaus"]);
  for (const set of sets) {
    const column = /^"(\w+)" = /.exec(set)?.[1];
    if (column === "visibleToBureaus") assert.equal(set, `"visibleToBureaus" = false`);
    else assert.match(set, new RegExp(`^"${column}" = CASE WHEN .* ELSE "${column}" END$`), `${column} keeps what the member chose`);
  }
  for (const kept of ["rashi", "nakshatra", "manglik", "birthPlace", "about"]) assert.ok(!updates.some((statement) => statement.includes(`"${kept}" =`)), `${kept} is never rewritten`);
});

test("a reviewed profile goes back for review when what was reviewed changes", () => {
  const stored = { fullName: "Asha Rao", gender: "Female", dateOfBirth: "1996-03-14", maritalStatus: "Never Married", religion: "Hindu", community: "Brahmin", education: "MBA / PGDM", profession: "Teacher", company: null, annualIncomeLakhs: 0, about: "Hello" };
  for (const change of [{ fullName: "Asha Rao Kulkarni" }, { gender: "Male" }, { dateOfBirth: "1995-03-14" }, { maritalStatus: "Divorced" }, { religion: "Jain" }, { community: "Maratha" }, { education: "Ph.D" }, { profession: "Professor" }, { company: "Infosys" }, { annualIncomeLakhs: 12 }, { about: "Hello there" }]) {
    assert.equal(needsReviewAgain(stored, change), true, JSON.stringify(change));
  }
  assert.equal(needsReviewAgain(stored, {}), false);
  assert.equal(needsReviewAgain(stored, { fullName: " Asha Rao ", company: "", about: "Hello", annualIncomeLakhs: 0 }), false, "the same values, sent again");
  // Height, family, lifestyle and contact details are not what the review vouched for.
  assert.equal(needsReviewAgain(stored, { heightCm: 170, diet: "Vegan", city: "Pune", contactPhone: "+919876543210", familyType: "Joint" } as never), false);
});

test("shared field rules: required answers, and blanks that mean not answered", () => {
  const ok = (key: keyof typeof profileFields, value: unknown) => profileFields[key].safeParse(value).success;
  const message = (key: keyof typeof profileFields, value: unknown) => profileFields[key].safeParse(value).error?.issues[0]?.message;
  assert.deepEqual([ok("heightCm", 120), ok("heightCm", 220), ok("heightCm", 119), ok("heightCm", 221), ok("heightCm", 0), ok("heightCm", null)], [true, true, false, false, false, false]);
  assert.equal(message("heightCm", 0), "Select a height.");
  assert.equal(message("heightCm", null), "Select a height.");
  assert.equal(message("maritalStatus", ""), "Select a marital status.");
  assert.equal(message("diet", null), "Select a diet.", "diet is a required answer, so it cannot be blanked");
  assert.equal(message("children", "MAYBE"), "Select yes or no for children.");
  assert.deepEqual([ok("children", null), ok("children", "NONE"), ok("children", "WITH_ME"), ok("children", "ELSEWHERE")], [true, true, true, true]);
  for (const key of ["familyType", "familyValues", "siblingsCount", "drinking", "smoking"] as const) assert.equal(ok(key, null), true, `${key} may be left blank`);
  assert.deepEqual([ok("siblingsCount", 0), ok("siblingsCount", -1), ok("familyType", "Joint"), ok("familyType", "")], [true, false, true, false]);
  assert.deepEqual([ok("community", ""), ok("community", "Prefer not to say")], [true, true]);
  assert.deepEqual(["EXACT", "ROUGH", "UNKNOWN", "NOT_USED", "", "exact"].map((status) => ok("birthTimeStatus", status)), [true, true, true, true, false, false]);
  assert.equal(message("birthTimeStatus", ""), "Select one of the answers.");
  assert.equal(message("birthTime", "25:99"), "Enter the hour and minute, for example 6 and 45.");
  assert.equal(message("birthTimeBand", "08:00-04:00"), "Select the part of the day.");
  assert.deepEqual([ok("birthTimeBand", "20:00-24:00"), ok("birthTimeBand", null), ok("birthTime", "06:45"), ok("birthTime", null)], [true, true, true, true]);
  assert.deepEqual([ok("cityId", 1275339), ok("cityId", 0), ok("cityId", "1275339"), ok("birthPlaceId", null)], [true, false, false, true]);
  assert.equal(profileFields.birthPlaceCountry.parse("ae"), "AE");
  assert.equal(ok("birthPlaceCountry", "UAE"), false);

  assert.deepEqual(storedBlanks({ familyType: null, familyValues: "Liberal", siblingsCount: null, drinking: null, smoking: "No", about: "x" }), { familyType: "", familyValues: "Liberal", siblingsCount: -1, drinking: "", smoking: "No", about: "x" });
  assert.deepEqual(storedBlanks({ siblingsCount: 0 }), { siblingsCount: 0 });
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

  // The answer to the birth time question and the part of the day are as private as the time itself.
  const birth = { shareHoroscope: false, rashi: "Mesha (Aries)", birthTime: null, birthPlace: "Pune", birthTimeStatus: "ROUGH", birthTimeBand: "04:00-08:00" };
  const birthSeen = (viewerRole: string, hasMutualMatch: boolean, over = {}) => {
    const v = seen(viewerRole, hasMutualMatch, { ...birth, ...over }) as unknown as typeof birth;
    return [v.rashi, v.birthPlace, v.birthTimeStatus, v.birthTimeBand];
  };
  assert.deepEqual(birthSeen("USER", false), [null, null, null, null]);
  assert.deepEqual(birthSeen("USER", true), [null, null, null, null], "a match alone shows nothing while sharing is off");
  assert.deepEqual(birthSeen("USER", false, { shareHoroscope: true }), ["Mesha (Aries)", null, null, null]);
  assert.deepEqual(birthSeen("USER", true, { shareHoroscope: true }), ["Mesha (Aries)", "Pune", "ROUGH", "04:00-08:00"]);
  assert.equal(birthSeen("USER", false, { shareHoroscope: true, birthTimeStatus: "NOT_USED" })[2], null, "\"We do not use horoscopes\" is never shown to others");
  assert.deepEqual(birthSeen("ADMIN", false), ["Mesha (Aries)", "Pune", "ROUGH", "04:00-08:00"]);
});

const birthRow = {
  id: "a", userId: "u1", onboardedAt: "2026-01-01", detailsConfirmedAt: "2026-01-02", dateOfBirth: "1998-04-02", gender: "Female",
  managedByBureauId: null as string | null, hideContactInfo: true, contactPhone: "+919876543210", contactEmail: "a@b.c",
  shareHoroscope: true, rashi: "Mesha (Aries)", nakshatra: "Ashwini", manglik: "No", gotra: "Kashyap",
  birthTimeStatus: "EXACT" as string | null, birthTime: "06:45", birthTimeBand: "04:00-08:00", birthPlace: "Pune",
  birthLat: 18.5, birthLng: 73.8, birthTz: "Asia/Kolkata",
  familyType: "Nuclear", familyValues: "Moderate", siblingsCount: 1, diet: "Vegetarian", drinking: "No", smoking: "No",
  heightCm: 160, maritalStatus: "Never Married",
};
const HORO = ["rashi", "nakshatra", "manglik", "gotra"];
const TIMES = ["birthTime", "birthPlace", "birthTimeBand", "birthTimeStatus"];
const view = (over: Partial<typeof birthRow>, viewer: "other" | "matched" | "owner" | "bureau" | "admin") =>
  sanitizeCandidateForViewer({ ...birthRow, ...over }, {
    viewerRole: viewer === "admin" ? "ADMIN" : viewer === "bureau" ? "BUREAU" : "USER",
    viewerCandidateId: viewer === "owner" ? "a" : "x",
    viewerBureauId: viewer === "bureau" ? "b" : null,
    hasMutualMatch: viewer === "matched",
  }) as unknown as Record<string, unknown>;
const hidden = (row: Record<string, unknown>) => [...HORO, ...TIMES].filter((key) => row[key] === null);

test("birth columns follow sharing and the match, and coordinates reach nobody", () => {
  for (const viewer of ["other", "matched", "owner", "bureau", "admin"] as const) {
    const row = view(viewer === "bureau" ? { managedByBureauId: "b" } : {}, viewer);
    for (const key of ["birthLat", "birthLng", "birthTz", "detailsConfirmedAt", "userId"]) assert.ok(!(key in row), viewer + " " + key);
  }
  assert.deepEqual(hidden(view({ shareHoroscope: false }, "matched")), [...HORO, ...TIMES]);
  assert.deepEqual(hidden(view({}, "other")), TIMES);
  assert.deepEqual(hidden(view({}, "matched")), []);
  assert.deepEqual(hidden(view({ shareHoroscope: false }, "owner")), []);
  // Not asked yet: the values may have been typed, so others get none of the three.
  assert.deepEqual(hidden(view({ birthTimeStatus: null }, "other")), ["rashi", "nakshatra", "manglik", ...TIMES]);
  assert.deepEqual(hidden(view({ birthTimeStatus: null }, "matched")), ["rashi", "nakshatra", "manglik", "birthTimeStatus"]);
  assert.equal(view({ birthTimeStatus: null }, "owner").rashi, "Mesha (Aries)");
});

test("defaults nobody chose are blank for others and stored values for the owner, bureau and admin", () => {
  const rows = ["familyType", "familyValues", "siblingsCount", "diet", "drinking", "smoking", "heightCm", "maritalStatus"] as const;
  const values = (row: Record<string, unknown>) => rows.map((key) => row[key]);
  const stored = ["Nuclear", "Moderate", 1, "Vegetarian", "No", "No", 160, "Never Married"];
  assert.deepEqual(values(view({ detailsConfirmedAt: "" }, "other")), ["", "", -1, "", "", "", 0, ""]);
  assert.deepEqual(values(view({ detailsConfirmedAt: "" }, "owner")), stored);
  assert.deepEqual(values(view({ detailsConfirmedAt: "" }, "admin")), stored);
  assert.deepEqual(values(view({ detailsConfirmedAt: "", managedByBureauId: "b" }, "bureau")), stored);
  assert.deepEqual(values(view({}, "other")), stored);
});

test("the contact person is named only after a match, and only when it is someone else", () => {
  const profile = { managedByLabel: "Parent", fullName: "Asha Rao" };
  const matched = { matched: true, privileged: false };
  assert.deepEqual(contactPersonFor(profile, "Ramesh Rao", matched), { name: "Ramesh Rao", relation: "parent" });
  assert.deepEqual(contactPersonFor({ ...profile, managedByLabel: "Sibling" }, "Ravi", { matched: false, privileged: true }), { name: "Ravi", relation: "brother or sister" });
  assert.equal(contactPersonFor(profile, "  asha  RAO ", matched), null);
  assert.equal(contactPersonFor(profile, "", matched), null);
  for (const managedByLabel of ["Self", "Bureau"]) assert.equal(contactPersonFor({ ...profile, managedByLabel }, "Ramesh", matched), null);
  // Public contact details open the phone, never the relative's name.
  const open = sanitizeCandidateForViewer({ ...birthRow, hideContactInfo: false }, { viewerRole: "USER", viewerCandidateId: "x" });
  assert.equal(open.contactUnlocked, true);
  assert.equal(contactPersonFor(profile, "Ramesh Rao", { matched: false, privileged: false }), null);
});

test("no guna milan while the birth question is unanswered", () => {
  const bride = { gender: "Female", rashi: "Mesha (Aries)", nakshatra: "Ashwini", shareHoroscope: true, birthTimeStatus: "EXACT" as string | null };
  const groom = { ...bride, gender: "Male" };
  assert.ok(gunaBetween(bride, groom));
  assert.equal(gunaBetween(bride, { ...groom, birthTimeStatus: null }), null);
  assert.equal(gunaBetween({ ...bride, birthTimeStatus: "" }, groom), null);
});

test("where someone lives: the listed spelling, and a state only in India", () => {
  const pune = { city: "Pune", state: "Maharashtra", country: "India" };
  assert.deepEqual(locationChanges(pune, { city: "bangalore" }), { ok: true, data: { city: "Bengaluru", state: "Karnataka" } });
  assert.deepEqual(locationChanges(pune, { city: "Zzqx Nagar" }), { ok: false, field: "state" });
  assert.deepEqual(locationChanges(pune, { city: "Dubai", country: "UAE" }), { ok: true, data: { city: "Dubai", country: "UAE", state: "" } });
  assert.deepEqual(locationChanges(pune, {}), { ok: true, data: {} });
  assert.deepEqual(locationChanges(pune, { cityId: 999_999_999 }), { ok: false, field: "city" });
});

test("profile codes don't repeat", () => {
  assert.equal(new Set(Array.from({ length: 2000 }, newProfileCode)).size, 2000);
});

test("an administrator may tighten a member's privacy choices but not loosen them", () => {
  const strict = { userId: "u", hideContactInfo: true, blurPhotos: true, shareHoroscope: false, visibleToBureaus: false };
  const loosened = { hideContactInfo: false, blurPhotos: false, shareHoroscope: true, visibleToBureaus: true };
  for (const [key, value] of Object.entries(loosened)) assert.ok(refuseLoosening(strict, { [key]: value }), key);
  assert.equal(refuseLoosening(strict, strict), null);
  const open = { userId: "u", ...loosened };
  assert.equal(refuseLoosening(open, strict), null, "tightening is allowed");
  assert.equal(refuseLoosening(open, loosened), null, "nothing changes");
  assert.equal(refuseLoosening({ ...strict, userId: null }, loosened), null, "a bureau client has no member to protect");
});

test("others are not told that a member would rather not say the community", () => {
  const row = { id: "a", userId: "u", dateOfBirth: "1995-01-01", managedByBureauId: null, hideContactInfo: true, contactPhone: null, contactEmail: null, community: "Prefer not to say", onboardedAt: new Date(), detailsConfirmedAt: new Date() };
  const seen = (viewerCandidateId: string) => (sanitizeCandidateForViewer(row, { viewerRole: "USER", viewerCandidateId }) as unknown as { community: string }).community;
  assert.equal(seen("b"), "");
  assert.equal(seen("a"), "Prefer not to say");
});

test("a bureau's client is public only while the bureau is approved and its account active", () => {
  // Pending and rejected bureaus fail approvalStatus; a banned one fails the account's status.
  assert.deepEqual(PUBLIC_PROFILE.OR, [
    { userId: null, managedByBureau: { is: { approvalStatus: "APPROVED", user: { status: "ACTIVE" } } } },
    { user: { is: { status: "ACTIVE" } } },
  ]);
});

test("a client with no number of its own uses the bureau's current one", () => {
  const bureau = { businessName: "Vivah", contactPhone: "+919811122334", contactEmail: "office@vivah.in" };
  const client = { userId: null, contactPhone: null as string | null, contactEmail: null as string | null, managedByBureau: bureau };
  const shown = withBureauContact(client);
  assert.equal(shown.contactPhone, "+919811122334");
  assert.equal(shown.contactEmail, "office@vivah.in");
  assert.deepEqual(shown.managedByBureau, { businessName: "Vivah" }, "the nested bureau keeps no contact details");
  assert.equal(withBureauContact({ ...client, contactPhone: "+919000000001" }).contactPhone, "+919000000001");
  assert.equal(withBureauContact({ ...client, managedByBureau: { ...bureau, contactPhone: "Not provided" } }).contactPhone, null);
  assert.equal(withBureauContact({ ...client, userId: "u1" }).contactPhone, null, "a member never takes a bureau's number");
  // The bureau's own number typed again is not stored; a different one is.
  assert.deepEqual(ownContact({ contactPhone: "+91 98111 22334", contactEmail: "Office@Vivah.in" }, bureau), { contactPhone: null, contactEmail: null });
  assert.equal(ownContact({ contactPhone: "+919000000001" }, bureau).contactPhone, "+919000000001");
});

test("a decline can be undone by the person who declined, not by the sender", () => {
  assert.equal(canTransition("DECLINED", "PENDING", "recipient"), true);
  assert.equal(canTransition("DECLINED", "PENDING", "sender"), false);
});

test("the review notice names what changed", () => {
  const stored = { fullName: "Asha Rao", profession: "Teacher", company: null, about: "" };
  assert.deepEqual(reviewChanges(stored, { fullName: "Asha R", company: "" }), ["fullName"]);
  assert.equal(reviewNotice(["fullName"]), "Saved. The profile goes back for review because the name changed.");
  assert.equal(reviewNotice(["profession", "annualIncomeLakhs"]), "Saved. The profile goes back for review because the profession and income changed.");
  assert.equal(reviewNotice(["fullName", "religion", "about"]), "Saved. The profile goes back for review because the main details changed.");
});

test("a report keeps the last 20 messages, oldest first", () => {
  const newestFirst = Array.from({ length: 25 }, (_, i) => ({ fromCandidateId: i % 2 ? "them" : "me", body: `m${25 - i}`, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 25 - i)) }));
  const kept = readEvidence(toEvidence(newestFirst, "me"));
  assert.equal(kept.length, 20);
  assert.deepEqual([kept[0].body, kept[19].body, kept[19].from, kept[18].from], ["m6", "m25", "reporter", "reported"]);
  assert.equal(toEvidence([], "me"), null);
  assert.deepEqual(readEvidence("not json"), []);
});

test("deleting an account writes down its open reports first", () => {
  const report = (id: string, reason: string) => ({ reason, details: null, evidence: null, reportedCandidate: { id, profileCode: `SUT-${id}` } });
  const records = deletionRecords([report("A", "Asking for money"), report("A", "Already married")], [{ ...report("B", "Something else"), details: "Rude" }], "SUT-A");
  assert.deepEqual(records.map((r) => r.entityId), ["A", "B"]);
  assert.equal(records[0].summary, "Profile SUT-A was deleted by its owner with 2 open reports about it: Asking for money; Already married.");
  assert.equal(records[1].summary, "A deleted account (SUT-A) had an open report about SUT-B: Something else.\nDetails: Rude");
  assert.deepEqual(deletionRecords([], [], "SUT-A"), []);
});
