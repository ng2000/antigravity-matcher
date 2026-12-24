import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  BIRTH_BANDS, BIRTH_STATUSES, birthTimeLabel, from24h, isValidBand, parentBand, readHour, timeEcho, to24h, usesHoroscopeGate,
} from "../src/lib/birth";
import {
  CHILDREN, COMMON_MOTHER_TONGUES, COMMUNITIES, COMMUNITIES_BY_RELIGION, COMMUNITY_LABEL, CREATED_BY_LABEL, DIET_LABEL, DIETS, GOTRA_RELIGIONS,
  HOROSCOPE_RELIGIONS, INDIA_STATES, MANGLIK_OPTIONS, MARITAL_STATUS_LABEL, MARITAL_STATUSES, METRO_AREAS, MOTHER_TONGUES, RELATION_WORD, RELIGIONS,
} from "../src/lib/constants";
import { computeCompletionScore, formatHeight, formatHeightShort } from "../src/lib/matching";
import {
  aboutDraft, checklist, communityRule, factRows, firstRunStep, gunaPrompt, LIVE_REQUIREMENTS, lostRequirement, missingForLive, savedCleanUps, newProfileFacts, oldDefaultKeys, sharesHoroscope,
  shownCommunity, stepNumber, stepsLeft, unconfirmedDefaults, withoutUnconfirmedDefaults, type TierProfile,
} from "../src/lib/profile-tiers";
import { firstName, voice } from "../src/lib/voice";

const root = typeof __dirname === "string" ? join(__dirname, "..") : process.cwd();

/** A new member straight after sign-up: the four sign-up answers and nothing else. */
const fresh = (): TierProfile => ({
  ...newProfileFacts(),
  userId: "u1",
  managedByLabel: "Self",
  fullName: "Asha Rao",
  gender: "Female",
  dateOfBirth: "1996-03-14",
  country: "India",
  onboardedAt: null,
  detailsConfirmedAt: null,
});

/** Every required answer given, and nothing optional. */
const required = (): TierProfile => ({
  ...fresh(),
  religion: "Hindu",
  community: "Brahmin",
  motherTongue: "Marathi",
  birthTimeStatus: "UNKNOWN",
  maritalStatus: "Never Married",
  heightCm: 163,
  diet: "Vegetarian",
  city: "Pune",
  state: "Maharashtra",
  education: "B.Tech / B.E.",
  profession: "Civil engineer",
});

const FORBIDDEN = ["0'0\"", ", values", "-1"];

test("a fresh profile states no facts and starts with photos blurred", () => {
  const facts = newProfileFacts();
  assert.equal(facts.heightCm, 0);
  assert.equal(facts.siblingsCount, -1);
  for (const key of ["maritalStatus", "familyType", "familyValues", "diet", "drinking", "smoking", "religion", "community", "motherTongue", "city", "state", "education", "profession", "about"] as const) {
    assert.equal(facts[key], "", key);
  }
  assert.equal(facts.children, null);
  assert.equal(facts.annualIncomeLakhs, 0);
  assert.equal(facts.birthTimeStatus, null, "the birth question has not been asked");
  assert.equal(facts.visibleToBureaus, false, "bureaus see nothing until the member says yes");
  assert.equal(facts.blurPhotos, true);
  assert.equal(facts.shareHoroscope, false);
  assert.equal(facts.hideContactInfo, true);
  assert.equal(facts.verificationStatus, "PENDING");
  assert.equal(facts.completionScore, 0);
  assert.equal(facts.hobbies, "[]");
  assert.notEqual(newProfileFacts(), newProfileFacts(), "each profile gets its own copy");

  // Nothing a stranger could read, and nothing that looks like an answer.
  assert.deepEqual(factRows({ ...fresh(), dateOfBirth: "" }), []);
  assert.equal(checklist(fresh()).score, 0);
  assert.equal(computeCompletionScore(fresh()), 0);
});

test("no column default states a fact", () => {
  const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
  const model = schema.slice(schema.indexOf("model CandidateProfile {"), schema.indexOf("model CandidatePhoto {"));
  const defaults: Record<string, string> = {
    heightCm: "0", maritalStatus: '""', familyType: '""', familyValues: '""', siblingsCount: "-1", diet: '""', drinking: '""', smoking: '""',
    annualIncomeLakhs: "0", visibleToBureaus: "false", verificationStatus: '"PENDING"', completionScore: "0",
  };
  for (const [field, value] of Object.entries(defaults)) {
    const line = model.split("\n").find((l) => new RegExp(`^\\s*${field}\\s`).test(l));
    assert.ok(line, `${field} is in the schema`);
    assert.ok(line.includes(`@default(${value})`), `${field} must default to ${value}: ${line.trim()}`);
  }
  for (const old of ['@default(168)', '@default("Never Married")', '@default("Nuclear")', '@default("Moderate")', '@default("Vegetarian")', '@default("No")', '@default("VERIFIED")', "@default(80)", "@default(10)"]) {
    assert.ok(!model.includes(old), `${old} was put back`);
  }
  for (const column of ["birthTimeStatus", "birthTimeBand", "birthLat", "birthLng", "birthTz", "children", "detailsConfirmedAt"]) {
    assert.match(model, new RegExp(`\\n\\s*${column}\\s+\\w+\\?`), `${column} is a nullable column`);
  }
});

test("blank facts never reach a screen", () => {
  assert.equal(formatHeight(0), "");
  assert.equal(formatHeight(119), "");
  assert.equal(formatHeightShort(0), "");
  assert.equal(formatHeight(170), "5'7\" (170 cm)");
  assert.equal(formatHeightShort(163), "5'4\"");

  // Every optional fact blank: only what was asked shows, with no empty label or stand-in value.
  // "We do not use horoscopes" is an answer, and it is never shown to anyone.
  const bare = { ...required(), community: "Prefer not to say", dateOfBirth: "", birthTimeStatus: "NOT_USED" };
  for (const view of [factRows(bare), factRows(bare, { own: true }), factRows(fresh()), factRows(fresh(), { own: true })]) {
    for (const group of view) {
      assert.ok(group.title && group.rows.length > 0, "no empty group");
      for (const row of group.rows) {
        assert.ok(row.label.trim() && row.value.trim(), `empty row ${row.key}`);
        for (const bad of FORBIDDEN) assert.ok(!row.value.includes(bad), `${row.key}: ${row.value}`);
      }
    }
  }
  const others = factRows(bare).flatMap((g) => g.rows.map((r) => r.key));
  assert.deepEqual(others, ["maritalStatus", "heightCm", "religion", "motherTongue", "livesIn", "education", "profession", "diet"]);
  assert.ok(!JSON.stringify(factRows(bare)).includes("Prefer not to say"));
  assert.equal(shownCommunity("Prefer not to say"), "");
  assert.equal(shownCommunity(""), "");
  assert.equal(shownCommunity("Brahmin"), "Brahmin");

  // The member's own page says "Not added" for what is missing, and keeps their own "Prefer not to say".
  const own = Object.fromEntries(factRows(bare, { own: true }).flatMap((g) => g.rows.map((r) => [r.key, r.value])));
  for (const key of ["familyType", "familyValues", "siblingsCount", "drinking", "smoking", "annualIncomeLakhs"]) assert.equal(own[key], "Not added", key);
  assert.equal(own.community, "Prefer not to say");
  assert.equal(own.children, undefined, "children are asked only of people who were married before");

  const full = { ...required(), maritalStatus: "Divorced", children: "WITH_ME", siblingsCount: 0, familyType: "Joint", familyValues: "Traditional", diet: "Non-Vegetarian", annualIncomeLakhs: 18, state: "Maharashtra" };
  const rows = Object.fromEntries(factRows(full).flatMap((g) => g.rows.map((r) => [r.key, `${r.label}: ${r.value}`])));
  assert.equal(rows.maritalStatus, "Marital status: Divorced");
  assert.equal(rows.children, "Children: Yes, living with her");
  assert.equal(rows.siblingsCount, "Brothers and sisters: None");
  assert.equal(rows.diet, "Diet: Non-vegetarian", "stored values keep their spelling, labels are in sentence case");
  assert.equal(rows.livesIn, "Lives in: Pune, Maharashtra");
  assert.equal(rows.dateOfBirth, "Date of birth: 14 March 1996");
  assert.equal(rows.annualIncomeLakhs, "Yearly income: ₹18 LPA");
  assert.equal(factRows({ ...full, children: "WITH_ME" }, { own: true })[0].rows.find((r) => r.key === "children")?.value, "Yes, living with me");
  assert.equal(factRows({ ...full, city: "Dubai", state: "", country: "United Arab Emirates" })[2].rows[0].value, "Dubai, United Arab Emirates");
  assert.equal(factRows({ ...full, city: "Goa", state: "Goa" })[2].rows[0].value, "Goa");

  // A horoscope row appears only for a value that exists. A typed "Don't know" is not a manglik value.
  assert.ok(!factRows({ ...full, birthTimeStatus: "NOT_USED" }).some((g) => g.key === "horoscope"));
  assert.ok(!factRows({ ...full, birthTimeStatus: null }).some((g) => g.key === "horoscope"));
  const stars = factRows({ ...full, rashi: "Mesha (Aries)", manglik: "Don't know", birthTimeStatus: "ROUGH", birthTimeBand: "04:00-08:00", birthPlace: "Sangli, Maharashtra" }).find((g) => g.key === "horoscope");
  assert.deepEqual(stars?.rows.map((r) => `${r.label}: ${r.value}`), ["Rashi: Mesha (Aries)", "Birth time: Early morning, 4 to 8 am (approximate)", "Birth place: Sangli, Maharashtra"]);
});

test("missingForLive() lists each missing answer with its step and nothing for a complete profile", () => {
  assert.deepEqual(missingForLive(required()), []);
  assert.equal(firstRunStep(required(), 0), "photo");
  assert.equal(firstRunStep(required(), 2), "check");

  const missing = missingForLive(fresh());
  assert.deepEqual(
    missing.map((m) => [m.key, m.step]),
    [["religion", "background"], ["motherTongue", "background"], ["birthTimeStatus", "birth"], ["maritalStatus", "basics"], ["heightCm", "basics"], ["diet", "basics"], ["city", "work"], ["education", "work"], ["profession", "work"]]
  );
  assert.equal(firstRunStep(fresh(), 3), "background");
  assert.ok(missing.every((m) => m.label && m.message.endsWith(".")));

  // One answer missing at a time: the right key, step and wording.
  const cases: [Partial<TierProfile>, string, string, string, string][] = [
    [{ religion: "" }, "religion", "background", "religion", "Select a religion."],
    [{ community: "" }, "community", "background", "community", "Select a community, or tap Prefer not to say."],
    [{ religion: "Muslim", community: "" }, "community", "background", "sect", "Select a sect, or tap Prefer not to say."],
    [{ religion: "Christian", community: "" }, "community", "background", "denomination", "Select a denomination, or tap Prefer not to say."],
    [{ motherTongue: "" }, "motherTongue", "background", "mother tongue", "Select a mother tongue."],
    [{ birthTimeStatus: null }, "birthTimeStatus", "birth", "birth details", "Select one of the answers."],
    [{ birthTimeStatus: "EXACT", birthTime: null }, "birthTime", "birth", "birth time", "Enter the hour and minute, for example 6 and 45."],
    [{ birthTimeStatus: "ROUGH", birthTimeBand: null }, "birthTimeBand", "birth", "rough birth time", "Select the part of the day."],
    [{ maritalStatus: "" }, "maritalStatus", "basics", "marital status", "Select a marital status."],
    [{ maritalStatus: "Divorced", children: null }, "children", "basics", "answer about children", "Select yes or no for children."],
    [{ heightCm: 0 }, "heightCm", "basics", "height", "Select a height."],
    [{ diet: "" }, "diet", "basics", "diet", "Select a diet."],
    [{ city: "" }, "city", "work", "city", "Choose the city from the list, or tap My town is not listed."],
    [{ education: "" }, "education", "work", "education", "Select the highest education."],
    [{ profession: " " }, "profession", "work", "work", "Enter the work, for example Teacher, or choose Student or Not working."],
  ];
  for (const [change, key, step, label, message] of cases) {
    const profile = { ...required(), ...change };
    assert.deepEqual(missingForLive(profile), [{ key, label, step, message }], key);
    assert.equal(firstRunStep(profile, 5), step);
  }

  // Answers that do count: "Prefer not to say", a community that is optional or not asked,
  // each of the four birth answers, and children only for people who were married before.
  assert.deepEqual(missingForLive({ ...required(), community: "Prefer not to say" }), []);
  assert.deepEqual(missingForLive({ ...required(), religion: "Buddhist", community: "" }), []);
  assert.deepEqual(missingForLive({ ...required(), religion: "No religion", community: "" }), []);
  for (const status of BIRTH_STATUSES) {
    const answer = { ...required(), birthTimeStatus: status, birthTime: status === "EXACT" ? "06:45" : null, birthTimeBand: status === "ROUGH" ? "04:00-05:39" : null };
    assert.deepEqual(missingForLive(answer), [], status);
  }
  assert.equal(missingForLive({ ...required(), birthTimeStatus: "ROUGH", birthTimeBand: "04:00-09:00" })[0]?.key, "birthTimeBand", "a rough time spans four hours at most");
  assert.deepEqual(missingForLive({ ...required(), maritalStatus: "Widowed", children: "NONE" }), []);
  assert.deepEqual(missingForLive({ ...required(), maritalStatus: "Never Married", children: null }), []);
  // About, photo, phone, income and family are never gates.
  assert.deepEqual(missingForLive({ ...required(), about: "", contactPhone: null, annualIncomeLakhs: 0, familyType: "", siblingsCount: -1 }), []);

  // Steps are in the order the screens ask them, 4 to 9.
  const order = ["background", "birth", "basics", "work"];
  assert.deepEqual(LIVE_REQUIREMENTS.map((r) => order.indexOf(r.step)), [...LIVE_REQUIREMENTS.map((r) => order.indexOf(r.step))].sort());
  assert.deepEqual([stepNumber("background"), stepNumber("birth"), stepNumber("check")], [4, 5, 9]);
  assert.deepEqual([stepsLeft("work"), stepsLeft("check")], [3, 1]);
});

test("a visible profile cannot lose a required answer", () => {
  const before = required();
  assert.equal(lostRequirement(before, { ...before, about: "" }), null);
  assert.equal(lostRequirement(before, { ...before, diet: "" }), "diet");
  assert.equal(lostRequirement(before, { ...before, maritalStatus: "Divorced" }), "children");
  assert.equal(lostRequirement(before, { ...before, maritalStatus: "Divorced", children: "NONE" }), null);
  assert.equal(lostRequirement(before, { ...before, religion: "Muslim", ...savedCleanUps(before, { religion: "Muslim" }) }), "community");
  assert.equal(lostRequirement(before, { ...before, religion: "Muslim", ...savedCleanUps(before, { religion: "Muslim", community: "Sunni" }), community: "Sunni" }), null);
  const buddhist = { ...before, religion: "Buddhist", community: "" };
  assert.equal(lostRequirement(buddhist, { ...buddhist, religion: "Hindu" }), "community");
  // A row from before this release with old gaps can still save something else.
  const legacy = { ...before, birthTimeStatus: null, maritalStatus: "Divorced", children: null };
  assert.equal(lostRequirement(legacy, { ...legacy, about: "A new introduction." }), null);

  assert.deepEqual(savedCleanUps(before, { religion: "No religion", community: "Brahmin" }), { community: "" });
  assert.deepEqual(savedCleanUps({ ...before, children: "NONE" }, { maritalStatus: "Never Married" }), { children: null });
  assert.deepEqual(savedCleanUps(before, {}), {});
});

test("communityRule() for all ten religions", () => {
  const rules = Object.fromEntries(RELIGIONS.map((religion) => [religion, communityRule(religion)]));
  assert.deepEqual(rules, {
    Hindu: "required", Sikh: "required", Muslim: "required", Christian: "required", Jain: "required",
    Buddhist: "optional", Parsi: "optional", Jewish: "optional", Other: "optional",
    "No religion": "hidden",
  });
  assert.equal(RELIGIONS.length, 10);
  assert.equal(communityRule(""), "hidden", "nothing to ask before a religion is chosen");
  assert.equal(communityRule(null), "hidden");
});

test("unconfirmedDefaults() hides only the tapped-through signature", () => {
  const tapped = {
    ...required(), userId: "u1", onboardedAt: "2026-01-01T00:00:00.000Z", detailsConfirmedAt: null,
    familyType: "Nuclear", familyValues: "Moderate", siblingsCount: 1, diet: "Vegetarian", drinking: "No", smoking: "No",
    gender: "Female", heightCm: 157, maritalStatus: "Never Married",
  };
  const six = ["familyType", "familyValues", "siblingsCount", "diet", "drinking", "smoking"];
  assert.deepEqual(unconfirmedDefaults(tapped), six);

  // Confirmed, a bureau's client, or not shown yet: nothing is hidden.
  assert.deepEqual(unconfirmedDefaults({ ...tapped, detailsConfirmedAt: new Date() }), []);
  assert.deepEqual(unconfirmedDefaults({ ...tapped, userId: null, managedByBureauId: "b1" }), []);
  assert.deepEqual(unconfirmedDefaults({ ...tapped, onboardedAt: null }), []);

  // One changed value among the six means the member went through the form: everything shows.
  for (const change of [{ familyType: "Joint" }, { familyValues: "Liberal" }, { siblingsCount: 2 }, { diet: "Jain" }, { drinking: "Occasionally" }, { smoking: "Yes" }]) {
    assert.deepEqual(unconfirmedDefaults({ ...tapped, ...change }), [], JSON.stringify(change));
  }

  // Height and marital status join them only when the height is the old sign-up default for a bride or groom.
  assert.deepEqual(unconfirmedDefaults({ ...tapped, heightCm: 160 }), [...six, "heightCm", "maritalStatus"]);
  assert.deepEqual(unconfirmedDefaults({ ...tapped, gender: "Male", heightCm: 170 }), [...six, "heightCm", "maritalStatus"]);
  assert.deepEqual(unconfirmedDefaults({ ...tapped, gender: "Male", heightCm: 160 }), six, "160 was never the groom's default");
  assert.deepEqual(unconfirmedDefaults({ ...tapped, heightCm: 160, maritalStatus: "Divorced" }), six);
  assert.deepEqual(unconfirmedDefaults({ ...tapped, heightCm: 183 }), six);

  // What others get: the rows blanked, nothing else touched, and the stored row left alone.
  const seen = withoutUnconfirmedDefaults({ ...tapped, heightCm: 160 });
  assert.deepEqual(
    [seen.familyType, seen.familyValues, seen.siblingsCount, seen.diet, seen.drinking, seen.smoking, seen.heightCm, seen.maritalStatus],
    ["", "", -1, "", "", "", 0, ""]
  );
  assert.equal(seen.religion, "Hindu");
  assert.equal(tapped.diet, "Vegetarian");
  const confirmed = { ...tapped, detailsConfirmedAt: "2026-02-02T00:00:00.000Z" };
  assert.equal(withoutUnconfirmedDefaults(confirmed), confirmed, "a confirmed profile is passed through as it is");
  assert.ok(!JSON.stringify(factRows(seen)).includes("Vegetarian"));

  // The check screen asks about the family and lifestyle rows that still hold an old default.
  assert.deepEqual(oldDefaultKeys(tapped), ["familyType", "familyValues", "siblingsCount", "drinking", "smoking"]);
  assert.deepEqual(oldDefaultKeys({ ...tapped, familyType: "Joint", drinking: "Yes" }), ["familyValues", "siblingsCount", "smoking"]);
  assert.deepEqual(oldDefaultKeys(fresh()), []);
});

test("checklist() weights, the 55% start and the levels", () => {
  const live = { ...required(), onboardedAt: new Date() };
  const start = checklist(live);
  assert.equal(start.items.reduce((sum, item) => sum + item.weight, 0), 100);
  assert.deepEqual(start.items.map((i) => [i.key, i.weight]), [["core", 45], ["photo", 15], ["birth", 10], ["about", 8], ["phone", 6], ["family", 6], ["lifestyle", 4], ["work", 3], ["interests", 3]]);
  assert.equal(start.score, 55, "the required answers, no photo and no phone");
  assert.equal(start.level, "Essentials done");
  assert.deepEqual(start.items.filter((i) => i.done).map((i) => i.key), ["core", "birth"]);
  assert.equal(computeCompletionScore(live), 55);
  assert.equal(computeCompletionScore(live, 1), 70);

  // Any of the four birth answers counts, "I do not know it" and "We do not use horoscopes" alike.
  for (const status of BIRTH_STATUSES) assert.equal(checklist({ ...live, birthTimeStatus: status }).score, 55, status);
  assert.equal(checklist({ ...live, birthTimeStatus: null }).score, 45);

  // The core item is not undone by hiding the profile, and a bureau's client has it from the start.
  assert.equal(checklist({ ...live, profileStatus: "HIDDEN" } as TierProfile).items[0].done, true);
  assert.equal(checklist({ ...required(), userId: null, managedByBureauId: "b1", onboardedAt: null }).items[0].done, true);
  assert.equal(checklist(required()).items[0].done, false, "not shown yet");

  // Each item on its own.
  const withItem = (change: Partial<TierProfile>, photoCount = 0) => checklist({ ...live, ...change }, { photoCount }).score - 55;
  assert.equal(withItem({}, 1), 15);
  assert.equal(withItem({ about: "x".repeat(39) }), 0);
  assert.equal(withItem({ about: "x".repeat(40) }), 8, "40 characters, everywhere");
  assert.equal(withItem({ contactPhone: "+919876543210" }), 6);
  assert.equal(withItem({ familyType: "Joint", siblingsCount: 0 }), 0, "a parent's occupation is part of the family item");
  assert.equal(withItem({ familyType: "Joint", siblingsCount: 0, motherOccupation: "Teacher" }), 6);
  assert.equal(withItem({ drinking: "No" }), 0);
  assert.equal(withItem({ drinking: "No", smoking: "No" }), 4);
  assert.equal(withItem({ company: "Infosys" }), 3);
  assert.equal(withItem({ college: "COEP" }), 3);
  assert.equal(withItem({ annualIncomeLakhs: 12 }), 3);
  assert.equal(withItem({ hobbies: '["Trekking"]' }), 3);

  const all = { ...live, about: "x".repeat(40), contactPhone: "+919876543210", familyType: "Joint", siblingsCount: 2, fatherOccupation: "Farmer", drinking: "No", smoking: "No", college: "COEP", hobbies: '["Chess"]' };
  assert.equal(checklist(all, { photoCount: 1 }).score, 100);
  assert.equal(checklist(all, { photoCount: 1 }).level, "Complete");
  assert.equal(checklist(all).level, "Nearly complete", "85 without a photo");
  assert.equal(checklist({ ...all, hobbies: "[]" }, { photoCount: 1 }).level, "Complete", "97");
  assert.equal(checklist({ ...live, about: "x".repeat(40), contactPhone: "1" }, { photoCount: 0 }).level, "Essentials done", "69");
  assert.equal(checklist({ ...live, about: "x".repeat(40), contactPhone: "1" }, { photoCount: 0 }).score, 69);
  assert.ok(start.items.filter((i) => i.key !== "core").every((i) => i.benefit.endsWith(".") && i.opens));
});

test("sharing a horoscope needs an answer to the birth question", () => {
  assert.equal(sharesHoroscope({ shareHoroscope: true, birthTimeStatus: "EXACT" }), true);
  assert.equal(sharesHoroscope({ shareHoroscope: true, birthTimeStatus: "UNKNOWN" }), true);
  assert.equal(sharesHoroscope({ shareHoroscope: false, birthTimeStatus: "EXACT" }), false);
  assert.equal(sharesHoroscope({ shareHoroscope: true, birthTimeStatus: null }), false, "a member from before the question may have typed the values");
  assert.equal(sharesHoroscope({ shareHoroscope: true, birthTimeStatus: "NOT_USED" }), false);
});

test("every voice() example in the specification", () => {
  const self = voice({ managedByLabel: "Self", gender: "Female", fullName: "Asha Rao" });
  const parent = voice({ managedByLabel: "Parent", gender: "Female", fullName: "Asha Rao" });
  const sayings = (v: ReturnType<typeof voice>) => [
    v.birthHeading, v.horoscopeTitle, v.basicsHeading, v.whereQuestion, v.workQuestion, v.sameAsHome("Pune"), v.childrenWith, v.addToFinish("height"),
    v.aboutTitle, v.phoneLabel, v.phoneHint, v.consent, v.showProfile, v.nowVisible, v.hiddenBanner, v.viewed(5),
  ];
  assert.deepEqual(sayings(self), [
    "Birth details", "Your horoscope", "A few basics", "Where do you live now?", "What do you do?", "Same as where you live now: Pune", "Yes, living with me",
    "Add your height to finish.", "About you", "Phone number (optional)", "Shown only after a match.", "I am looking to marry.", "Show my profile",
    "Members can now see your profile.", "Your profile is hidden, so you can browse but not send interests.", "5 people viewed your profile in the last 30 days",
  ]);
  assert.deepEqual(sayings(parent), [
    "Asha's birth details", "Asha's horoscope", "A few basics about Asha", "Where does she live now?", "What does she do?", "Same as where she lives now: Pune",
    "Yes, living with her", "Add Asha's height to finish.", "About Asha", "Phone number families should call (optional)", "Yours or Asha's. Shown only after a match.",
    "Asha knows about this profile and is looking to marry.", "Show Asha's profile", "Members can now see Asha's profile.",
    "Asha's profile is hidden, so you can browse but not send interests.", "5 people viewed Asha's profile in the last 30 days",
  ]);
  assert.equal(self.welcomeBack("Asha Rao", 3), "Welcome back, Asha. 3 steps left.");
  assert.equal(parent.welcomeBack("Ramesh Gupta", 3), "Welcome back, Ramesh. 3 steps left for Asha's profile.");
  assert.equal(parent.welcomeBack("Asha Rao", 1), "Welcome back. 1 step left for Asha's profile.", "an account that still carries the profile's name is not greeted by it");
  assert.equal(self.phoneHintFull, "Shown only after a match. We also call this number to confirm it is you if you forget your password.");
  assert.equal(parent.phoneHintFull, "Yours or Asha's. Shown only after a match. We also call this number to confirm it is you if you forget your password.");
  assert.equal(self.viewed(1), "1 person viewed your profile in the last 30 days");
  assert.equal(self.viewed(0), "Nobody has viewed your profile in the last 30 days");

  // The words themselves.
  assert.deepEqual([self.kind, self.who, self.whose, self.they, self.them, self.their], ["self", "you", "your", "you", "you", "your"]);
  assert.deepEqual([parent.kind, parent.who, parent.whose, parent.they, parent.them, parent.their], ["relative", "Asha", "Asha's", "she", "her", "her"]);
  const groom = voice({ managedByLabel: "Sibling", gender: "Male", fullName: "Rohan Deshmukh" });
  assert.deepEqual([groom.who, groom.whose, groom.they, groom.them, groom.their], ["Rohan", "Rohan's", "he", "him", "his"]);
  assert.equal(groom.childrenWith, "Yes, living with him");

  // Before the name is typed: the heading of sign-up screen 2 for each of the seven choices.
  const heading = (managedByLabel: string, gender: string) => voice({ managedByLabel, gender, fullName: "" }).nameHeading;
  assert.equal(heading("Self", ""), "Your name and date of birth");
  assert.equal(heading("Parent", "Male"), "Your son's name and date of birth");
  assert.equal(heading("Parent", "Female"), "Your daughter's name and date of birth");
  assert.equal(heading("Sibling", "Male"), "Your brother's name and date of birth");
  assert.equal(heading("Sibling", "Female"), "Your sister's name and date of birth");
  assert.equal(heading("Relative", ""), "Your relative's name and date of birth");
  assert.equal(heading("Friend", ""), "Your friend's name and date of birth");
  assert.equal(parent.nameHeading, "Your daughter's name and date of birth", "the heading does not change once the name is typed");
  const unnamed = voice({ managedByLabel: "Parent", gender: "Female", fullName: "" });
  assert.deepEqual([unnamed.who, unnamed.whose, unnamed.they], ["your daughter", "your daughter's", "she"]);
  assert.equal(unnamed.consent, "Your daughter knows about this profile and is looking to marry.");
  // "They" for a relative or friend before bride or groom is known.
  const friend = voice({ managedByLabel: "Friend", gender: "", fullName: "" });
  assert.deepEqual([friend.who, friend.they, friend.them, friend.their], ["your friend", "they", "them", "their"]);
  assert.equal(friend.whereQuestion, "Where do they live now?");
  assert.equal(friend.sameAsHome("Pune"), "Same as where they live now: Pune");

  // Bureau and admin screens.
  const staff = voice({ managedByLabel: "Parent", gender: "Female", fullName: "Asha Rao" }, "staff");
  assert.deepEqual([staff.kind, staff.who, staff.whose, staff.they, staff.them, staff.their], ["staff", "the client", "their", "they", "them", "their"]);
  assert.deepEqual([staff.shareQuestion, staff.aboutLabel, staff.whereQuestion], ["Show this horoscope to others?", "A few lines about them", "Where do they live now?"]);
  assert.equal(voice({ managedByLabel: "Bureau", gender: "Male", fullName: "Arjun Malhotra" }).kind, "staff", "a bureau's client is never addressed as you");
  assert.equal(self.shareQuestion, "Show this horoscope to others?");

  assert.equal(firstName("Asha Rao"), "Asha");
  assert.equal(firstName("  Dr. Asha Rao "), "Asha");
  assert.equal(firstName("Dr"), "Dr");
  assert.equal(firstName(""), "");
  assert.deepEqual([self, parent, groom, staff].flatMap((v) => sayings(v).filter((line) => /undefined|null|\s{2}/.test(line))), []);
});

test("aboutDraft() uses only facts that exist", () => {
  const asha = { ...required(), fullName: "Asha Rao", gender: "Female", college: "COEP", familyType: "Joint", siblingsCount: 2 };
  assert.equal(aboutDraft(asha), "I work as a civil engineer and live in Pune. I studied B.Tech / B.E. at COEP. My mother tongue is Marathi. I come from a joint family. I have 2 brothers and sisters.");
  assert.equal(aboutDraft({ ...required(), profession: "Student" }), "I am a student and live in Pune. I studied B.Tech / B.E. My mother tongue is Marathi.");
  assert.equal(aboutDraft({ ...required(), profession: "Not working" }), "I live in Pune. I studied B.Tech / B.E. My mother tongue is Marathi.");
  const byParent = { ...required(), managedByLabel: "Parent" };
  assert.equal(aboutDraft(byParent), "Asha works as a civil engineer and lives in Pune. She studied B.Tech / B.E. Her mother tongue is Marathi.");
  assert.equal(aboutDraft(byParent, voice(byParent)), aboutDraft(byParent));
  assert.equal(
    aboutDraft({ ...byParent, gender: "Male", fullName: "Rohan Rao", familyType: "Nuclear", siblingsCount: 1 }),
    "Rohan works as a civil engineer and lives in Pune. He studied B.Tech / B.E. His mother tongue is Marathi. He comes from a nuclear family. He has 1 brother or sister."
  );
  // A bureau's draft is still read by other families, so it names the person.
  assert.equal(aboutDraft(asha, "staff").split(". ")[0], "Asha works as a civil engineer and lives in Pune");

  // Nothing is invented: a fact that is missing leaves no sentence, and a blank profile leaves no text.
  assert.equal(aboutDraft(fresh()), "");
  assert.equal(aboutDraft({ ...fresh(), city: "Pune" }), "I live in Pune.");
  assert.equal(aboutDraft({ ...fresh(), profession: "AI Research Engineer" }), "I work as an AI research engineer.");
  assert.equal(aboutDraft({ ...fresh(), profession: "Staff UX Designer", city: "Bengaluru" }), "I work as a staff UX designer and live in Bengaluru.");
  assert.equal(aboutDraft({ ...fresh(), education: "Other", motherTongue: "Other", siblingsCount: 0 }), "I have no brothers or sisters.");
  assert.equal(aboutDraft({ ...fresh(), education: "Class 12", college: "DAV School" }), "I studied up to Class 12 at DAV School.");
  assert.equal(aboutDraft({ ...fresh(), education: "B.Tech / B.E." }), "I studied B.Tech / B.E.", "a short form that ends the sentence keeps one full stop");
  assert.equal(aboutDraft({ ...fresh(), education: "Ph.D", college: "IISc" }), "I studied for a Ph.D at IISc.");
  assert.equal(aboutDraft({ ...fresh(), managedByLabel: "Sibling", motherTongue: "Hindi", familyType: "Joint" }), "Asha's mother tongue is Hindi. She comes from a joint family.");
  for (const profile of [fresh(), required(), asha, byParent]) {
    const draft = aboutDraft(profile);
    for (const never of ["undefined", "null", "-1", "0'0", "Vegetarian", "Never", "Brahmin", "Hindu"]) assert.ok(!draft.includes(never), `${never} in: ${draft}`);
  }
});

test("lists: communities by religion, languages, states and labels", () => {
  assert.deepEqual(Object.keys(COMMUNITIES_BY_RELIGION), ["Hindu", "Sikh", "Muslim", "Christian", "Jain"]);
  for (const [religion, list] of Object.entries(COMMUNITIES_BY_RELIGION)) {
    assert.deepEqual([...list], [...list].sort(), `${religion} is A to Z`);
    assert.equal(new Set(list).size, list.length, `${religion} has no repeats`);
    assert.ok(!list.includes("Other") && !list.includes("Prefer not to say"), "the form adds the two catch-alls");
  }
  const has = (religion: string, names: string[]) => names.filter((name) => !COMMUNITIES_BY_RELIGION[religion].includes(name));
  assert.deepEqual(has("Hindu", ["Arora", "Bhumihar", "Bunt", "Chettiar", "Gounder", "Goud", "Kurmi", "Maheshwari", "Marwari", "Mudaliar", "Naidu", "Teli", "Thevar", "Vanniyar", "Vishwakarma"]), []);
  assert.deepEqual(has("Sikh", ["Arora", "Jat", "Khatri", "Ramgarhia", "Saini"]), []);
  assert.deepEqual(has("Muslim", ["Sunni", "Shia", "Dawoodi Bohra", "Khoja", "Memon"]), []);
  assert.deepEqual(has("Christian", ["Catholic", "Protestant", "Syrian Christian", "Orthodox", "Pentecostal", "Church of South India", "Mar Thoma"]), []);
  assert.deepEqual(has("Jain", ["Digambar", "Shwetambar"]), []);

  // Every value that could be chosen before is still on a list, so stored profiles and preferences keep working.
  const before = [
    "Punjabi", "Brahmin", "Agarwal", "Maratha", "Gujarati", "Rajput", "Sindhi", "Kayastha", "Nair", "Reddy", "Jat", "Sunni", "Catholic", "Digambar", "Khatri",
    "Bengali", "Baniya", "Iyer", "Iyengar", "Kshatriya", "Yadav", "Patel", "Lingayat", "Vokkaliga", "Kamma", "Kapu", "Nadar", "Ezhava", "Shia", "Syrian Christian",
    "Protestant", "Shwetambar", "Ramgarhia", "Scheduled Caste", "Scheduled Tribe", "Other", "Prefer not to say",
  ];
  assert.deepEqual(before.filter((name) => !COMMUNITIES.includes(name)), []);
  const union = COMMUNITIES.slice(0, -2);
  assert.deepEqual(COMMUNITIES.slice(-2), ["Other", "Prefer not to say"]);
  assert.deepEqual(union, [...new Set(Object.values(COMMUNITIES_BY_RELIGION).flat())].sort(), "the sorted union");

  assert.deepEqual([COMMUNITY_LABEL.Hindu, COMMUNITY_LABEL.Muslim, COMMUNITY_LABEL.Christian, COMMUNITY_LABEL.Jain, COMMUNITY_LABEL.Sikh], ["Community", "Sect", "Denomination", "Community", "Community"]);
  assert.deepEqual(RELIGIONS.filter((religion) => !COMMUNITY_LABEL[religion]), []);

  for (const tongue of ["Rajasthani", "Haryanvi", "Dogri", "Manipuri", "Chhattisgarhi", "Garhwali", "Kumaoni", "Pahari", "Khasi", "Mizo", "Santali", "Kodava", "Awadhi", "Magahi", "Other",
    "Hindi", "Punjabi", "Marathi", "Gujarati", "Bengali", "Tamil", "Telugu", "Malayalam", "Kannada", "Urdu", "English", "Odia", "Assamese", "Bhojpuri", "Konkani", "Kashmiri", "Sindhi", "Marwari", "Maithili", "Nepali", "Tulu"]) {
    assert.ok(MOTHER_TONGUES.includes(tongue), tongue);
  }
  assert.equal(MOTHER_TONGUES.at(-1), "Other");
  assert.deepEqual(MOTHER_TONGUES.slice(0, -1), [...MOTHER_TONGUES.slice(0, -1)].sort());
  assert.deepEqual(COMMON_MOTHER_TONGUES, ["Hindi", "Bengali", "Marathi", "Telugu", "Tamil", "Gujarati", "Urdu", "Kannada"]);
  assert.deepEqual(COMMON_MOTHER_TONGUES.filter((tongue) => !MOTHER_TONGUES.includes(tongue)), []);

  assert.equal(INDIA_STATES.length, 36);
  assert.equal(new Set(INDIA_STATES).size, 36);
  assert.deepEqual(INDIA_STATES, [...INDIA_STATES].sort());
  assert.deepEqual(Object.keys(METRO_AREAS), ["Delhi NCR", "Mumbai", "Goa"]);
  assert.deepEqual(METRO_AREAS["Delhi NCR"], ["Delhi", "New Delhi", "Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad"]);
  assert.deepEqual(METRO_AREAS.Mumbai, ["Navi Mumbai", "Thane"]);
  assert.deepEqual(METRO_AREAS.Goa, ["Panjim", "Madgaon", "Mormugao", "Mapusa", "Ponda", "Vasco da Gama"]);

  assert.deepEqual(CHILDREN.map((c) => [c.value, c.label]), [["NONE", "No"], ["WITH_ME", "Yes, living with me"], ["ELSEWHERE", "Yes, living elsewhere"]]);
  assert.deepEqual(CREATED_BY_LABEL, { Self: "Created by the member", Parent: "Created by a parent", Sibling: "Created by a brother or sister", Relative: "Created by a relative", Friend: "Created by a friend" });
  assert.deepEqual(RELATION_WORD, { Parent: "parent", Sibling: "brother or sister", Relative: "relative", Friend: "friend" });
  assert.deepEqual(MARITAL_STATUSES.map((status) => MARITAL_STATUS_LABEL[status]), ["Never married", "Divorced", "Widowed", "Awaiting divorce"]);
  assert.deepEqual(DIETS.map((diet) => DIET_LABEL[diet]), ["Vegetarian", "Eggetarian", "Non-vegetarian", "Vegan", "Jain"]);
  assert.deepEqual(HOROSCOPE_RELIGIONS, ["Hindu", "Jain", "Sikh", "Buddhist"]);
  assert.deepEqual(GOTRA_RELIGIONS, ["Hindu", "Jain", "Sikh"]);
  assert.deepEqual(MANGLIK_OPTIONS, ["No", "Yes", "Partial"], "\"Don't know\" is not a calculated value");
});

test("birth time: the boxes, the parts of the day and what a matched viewer reads", () => {
  // Hour, minute and AM or PM. 13 to 23 is a 24-hour time; 0 is 12 AM.
  assert.equal(to24h(6, 45, "AM"), "06:45");
  assert.equal(to24h("6", "45", "PM"), "18:45");
  assert.equal(to24h(12, 0, "AM"), "00:00");
  assert.equal(to24h(12, 0, "PM"), "12:00");
  assert.equal(to24h(0, 30, null), "00:30");
  assert.equal(to24h(18, 5, ""), "18:05");
  assert.equal(to24h(18, 5, "AM"), "18:05", "a 24-hour hour is PM whatever was selected");
  assert.equal(to24h(6, 45, null), null, "an hour of 1 to 12 needs AM or PM");
  for (const [hour, minute] of [[24, 0], [6, 60], ["", 5], [6, ""], ["x", 5], [-1, 5]] as const) assert.equal(to24h(hour, minute, "AM"), null);
  assert.deepEqual(readHour("18"), { hour: 6, period: "PM" });
  assert.deepEqual(readHour(0), { hour: 12, period: "AM" });
  assert.deepEqual(readHour(7), { hour: 7, period: null });
  assert.equal(readHour(24), null);
  assert.deepEqual(from24h("00:05"), { hour: 12, minute: 5, period: "AM" });
  assert.deepEqual(from24h("18:45"), { hour: 6, minute: 45, period: "PM" });
  assert.equal(from24h("24:00"), null);
  for (const time of ["00:00", "06:45", "11:59", "12:00", "18:05", "23:59"]) {
    const boxes = from24h(time)!;
    assert.equal(to24h(boxes.hour, boxes.minute, boxes.period), time);
  }
  assert.deepEqual(
    ["00:00", "03:59", "04:00", "06:45", "11:59", "12:00", "15:59", "16:00", "18:05", "19:59", "20:00", "23:59"].map(timeEcho),
    ["12:00 at night, after midnight", "3:59 at night, after midnight", "4:00 in the morning", "6:45 in the morning", "11:59 in the morning", "12:00 in the afternoon",
      "3:59 in the afternoon", "4:00 in the evening", "6:05 in the evening", "7:59 in the evening", "8:00 at night", "11:59 at night"]
  );
  assert.equal(timeEcho(""), "");

  // The six parts of the day cover it with no gap.
  assert.deepEqual(BIRTH_BANDS.map((b) => b.value), ["00:00-04:00", "04:00-08:00", "08:00-12:00", "12:00-16:00", "16:00-20:00", "20:00-24:00"]);
  assert.deepEqual(BIRTH_BANDS.map((b) => b.label), ["After midnight, 12 to 4 am", "Early morning, 4 to 8 am", "Morning, 8 am to 12 noon", "Afternoon, 12 to 4 pm", "Evening, 4 to 8 pm", "Night, 8 pm to 12 midnight"]);
  assert.ok(BIRTH_BANDS.every((b) => b.label === `${b.name}, ${b.hours}` && isValidBand(b.value, { maxHours: 4 })));
  assert.equal(isValidBand("04:00-05:39"), true);
  assert.equal(isValidBand("05:41-24:00"), true, "24:00 is allowed as the end");
  assert.equal(isValidBand("05:41-24:00", { maxHours: 4 }), false);
  for (const bad of ["08:00-04:00", "04:00-04:00", "24:00-25:00", "4:00-8:00", "04:00", "04:00-24:01", "", null, 5]) assert.equal(isValidBand(bad), false, String(bad));
  assert.equal(parentBand("04:00-05:39"), "04:00-08:00");
  assert.equal(parentBand("05:41-08:00"), "04:00-08:00");
  assert.equal(parentBand("20:00-24:00"), "20:00-24:00");
  assert.equal(parentBand("05:41-24:00"), null, "a part of a whole day can span several named parts");
  assert.equal(parentBand("nonsense"), null);

  assert.equal(birthTimeLabel("EXACT", "06:45", null), "6:45 am");
  assert.equal(birthTimeLabel("EXACT", "18:05", null), "6:05 pm");
  assert.equal(birthTimeLabel("ROUGH", null, "04:00-08:00"), "Early morning, 4 to 8 am (approximate)");
  assert.equal(birthTimeLabel("ROUGH", null, "04:00-05:39"), "Between 4:00 am and 5:39 am (approximate)");
  assert.equal(birthTimeLabel("UNKNOWN", null, null), "Not known");
  assert.equal(birthTimeLabel("UNKNOWN", null, "05:41-24:00"), "Not known", "also when a part of the day was chosen");
  assert.equal(birthTimeLabel("NOT_USED", "06:45", "04:00-08:00"), "", "never shown to anyone");
  assert.equal(birthTimeLabel(null, null, null), "");

  // Who is asked "Does your family use horoscopes for marriage?" first.
  assert.deepEqual(RELIGIONS.filter(usesHoroscopeGate), ["Muslim", "Christian", "Parsi", "Jewish", "Other", "No religion"]);
  assert.equal(usesHoroscopeGate(""), false);
});

test("gunaPrompt(): what a viewer with no guna milan is asked", () => {
  const other: TierProfile = { rashi: "Mesha (Aries)", nakshatra: "Ashwini" };
  const own = { rashi: "Mesha (Aries)", nakshatra: "Ashwini" };
  assert.equal(gunaPrompt({ birthTimeStatus: "NOT_USED" }, other), null);
  assert.equal(gunaPrompt({ birthTimeStatus: "EXACT", ...own, shareHoroscope: false }, other), "share");
  assert.equal(gunaPrompt({ birthTimeStatus: "EXACT", ...own, shareHoroscope: true }, other), null);
  assert.equal(gunaPrompt({ birthTimeStatus: "UNKNOWN" }, other), "star");
  assert.equal(gunaPrompt({ birthTimeStatus: "ROUGH", rashi: "Mesha (Aries)" }, other), "star");
  assert.equal(gunaPrompt({ birthTimeStatus: null }, other), "add");
  // Values typed before the birth question was answered are not the member's calculated ones.
  assert.equal(gunaPrompt({ birthTimeStatus: null, ...own, shareHoroscope: true }, other), "add");
  // Nothing the viewer does would bring a score when the other side's own values are missing.
  assert.equal(gunaPrompt({ birthTimeStatus: null }, { rashi: "Mesha (Aries)", nakshatra: null }), null);
});
