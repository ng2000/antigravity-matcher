import assert from "node:assert/strict";
import { test } from "node:test";
import { NAKSHATRAS, RASHIS } from "../src/lib/constants";
import {
  NAKSHATRA_NAMES, RASHI_NAMES, computeChart, gunaMilan, lahiriAyanamsa,
  type ChartInput, type KootaKey,
} from "../src/lib/horoscope";

const rashi = (sanskrit: string) => {
  const name = RASHI_NAMES.find((r) => r.startsWith(`${sanskrit} `));
  assert.ok(name, `unknown rashi ${sanskrit}`);
  return name;
};
/** Sidereal longitude from sign index (0 = Mesha) and degrees/minutes/seconds within the sign. */
const lon = (sign: number, d: number, m = 0, s = 0) => sign * 30 + d + m / 60 + s / 3600;

test("names are the app's own lists", () => {
  assert.equal(RASHI_NAMES, RASHIS);
  assert.equal(NAKSHATRA_NAMES, NAKSHATRAS);
  assert.equal(RASHI_NAMES.length, 12);
  assert.equal(NAKSHATRA_NAMES.length, 27);
});

test("Lahiri ayanamsa: value and rate", () => {
  // Indian Astronomical Ephemeris 2019 / Swiss Ephemeris: mean Lahiri at J2000.0 = 23°51'25.53"
  // https://www.astro.com/swisseph/swisseph.htm ("Lahiri ayanamsha")
  assert.ok(Math.abs(lahiriAyanamsa(0) - (23 + 51 / 60 + 25.53 / 3600)) < 1e-5);
  // Official definition: 23°15'00.658" (true) on 21 March 1956, 0h TT = JD 2435553.5.
  // Mean and true differ by nutation (≤ 18"), so allow 0.006°.
  assert.ok(Math.abs(lahiriAyanamsa(2435553.5 - 2451545) - (23 + 15 / 60 + 0.658 / 3600)) < 0.006);
  // Parashara's Light prints 23:07:19 for 15 Aug 1947 (India chart below).
  assert.ok(Math.abs(lahiriAyanamsa(-19132.3) - (23 + 7 / 60 + 19 / 3600)) < 0.006);
  // General precession: about 50.29" a year.
  const perYear = (lahiriAyanamsa(365.25) - lahiriAyanamsa(0)) * 3600;
  assert.ok(Math.abs(perYear - 50.29) < 0.01, `rate ${perYear}`);
});

// Published charts. AS = astrosage.com/celebrity-horoscope/<name>-birth-chart.asp,
// PB = panchangbodh.com/<name>-kundali (states Lahiri), PL = Parashara's Light printout at
// neelastro.in/image/INDIAN-INDEPENDENCE-CHART-1.pdf. Moon degrees are as printed.
// Manglik is derived from the published Mars sign with the module's rule
// (Mars in 1/2/4/7/8/12 from lagna = Yes, else from the Moon = Partial).
type Ref = {
  name: string; input: ChartInput;
  lagna: string; rashi: string; nakshatra: string; pada: number; moon: number;
  manglik: "Yes" | "No" | "Partial";
};
const CHARTS: Ref[] = [
  { // PL: Lagna Tau 07:46, Moon Can 03:59:01 Pushya 1, Mars Gem 07:27 (2nd from lagna). Moon 0°39' past the Punarvasu/Pushya boundary.
    name: "India independence, 15 Aug 1947 00:00 IST, Delhi",
    input: { date: "1947-08-15", time: "00:00", utcOffsetMinutes: 330, latitude: 28.667, longitude: 77.217 },
    lagna: "Vrishabha", rashi: "Karka", nakshatra: "Pushya", pada: 1, moon: lon(3, 3, 59, 1), manglik: "Yes",
  },
  { // AS: Asc Capricorn 24-44-16, Moon Taurus 10-02-15 Rohini 1, Mars Leo 29-16-14 (8th). PB agrees (Moon 10.04°).
    // Moon is 2' past the Krittika/Rohini boundary at 10°00' Taurus.
    name: "Barack Obama, 4 Aug 1961 19:24 HST, Honolulu",
    input: { date: "1961-08-04", time: "19:24", utcOffsetMinutes: -600, latitude: 21.3, longitude: -157.85 },
    lagna: "Makara", rashi: "Vrishabha", nakshatra: "Rohini", pada: 1, moon: lon(1, 10, 2, 15), manglik: "Yes",
  },
  { // AS (08:36:19, zone 5.5): Asc Libra 12-06-43, Moon Cancer 28-16-51 Ashlesha 4, Mars Libra 26-22-48 (1st).
    // PB gives the same instant as 07:45 Porbandar local mean time and Moon 28.27°. Moon 1°43' from the end of Ashlesha.
    name: "M. K. Gandhi, 2 Oct 1869, Porbandar",
    input: { date: "1869-10-02", time: "08:36", utcOffsetMinutes: 330, latitude: 21.667, longitude: 69.667 },
    lagna: "Tula", rashi: "Karka", nakshatra: "Ashlesha", pada: 4, moon: lon(3, 28, 16, 51), manglik: "Yes",
  },
  { // PB (Allahabad local mean time, UTC+5:27:23): Lagna Kark 28.91°, Moon Kark 18.10° Ashlesha 1, Mars Kanya 9.99° (3rd).
    name: "Jawaharlal Nehru, 14 Nov 1889 23:30 LMT, Allahabad",
    input: { date: "1889-11-14", time: "23:30", utcOffsetMinutes: 327, latitude: 25.4358, longitude: 81.8464 },
    lagna: "Karka", rashi: "Karka", nakshatra: "Ashlesha", pada: 1, moon: lon(3, 18.1), manglik: "No",
  },
  { // PB (Ulm local mean time, UTC+0:39:58): Lagna Mithun 19.57°, Moon Vrishchik 22.36° Jyeshtha 2, Mars Makar 4.74° (8th).
    name: "Albert Einstein, 14 Mar 1879 11:30 LMT, Ulm",
    input: { date: "1879-03-14", time: "11:30", utcOffsetMinutes: 40, latitude: 48.3986, longitude: 9.9911 },
    lagna: "Mithuna", rashi: "Vrishchika", nakshatra: "Jyeshtha", pada: 2, moon: lon(7, 22.36), manglik: "Yes",
  },
  { // AS: Asc Cancer 27-29-48, Moon Capricorn 05-35-20 Uttarashadha 3, Mars Leo 16-23-06 (2nd). PB Moon 5.59°.
    name: "Indira Gandhi, 19 Nov 1917 23:11 IST, Allahabad",
    input: { date: "1917-11-19", time: "23:11", utcOffsetMinutes: 330, latitude: 25.45, longitude: 81.85 },
    lagna: "Karka", rashi: "Makara", nakshatra: "Uttara Ashadha", pada: 3, moon: lon(9, 5, 35, 20), manglik: "Yes",
  },
  { // PB (British Summer Time, UTC+1): Lagna Dhanu 28.57°, Moon Kark 19.30° Ashlesha 1, Mars Makar 28.04° (2nd).
    // AstroSage uses UTC+0 for this birth and so gets a Capricorn lagna; BST was in force (from 18 Apr 1926).
    name: "Elizabeth II, 21 Apr 1926 02:40 BST, London",
    input: { date: "1926-04-21", time: "02:40", utcOffsetMinutes: 60, latitude: 51.5103, longitude: -0.1449 },
    lagna: "Dhanu", rashi: "Karka", nakshatra: "Ashlesha", pada: 1, moon: lon(3, 19.3), manglik: "Yes",
  },
  { // AS: Asc Scorpio 01-09-24, Moon Scorpio 08-48-22 Anuradha 2, Mars Scorpio 00-56-47 (1st). PB Moon 8.81°.
    name: "Narendra Modi, 17 Sep 1950 11:00 IST, Vadnagar",
    input: { date: "1950-09-17", time: "11:00", utcOffsetMinutes: 330, latitude: 23.783, longitude: 72.633 },
    lagna: "Vrishchika", rashi: "Vrishchika", nakshatra: "Anuradha", pada: 2, moon: lon(7, 8, 48, 22), manglik: "Yes",
  },
  { // AS: Asc Leo 29-03-13, Moon Pisces 14-30-37 Uttarabhadra 4, Mars Aries 05-50-48 (9th from lagna, 2nd from Moon). PB agrees.
    name: "Steve Jobs, 24 Feb 1955 19:15 PST, San Francisco",
    input: { date: "1955-02-24", time: "19:15", utcOffsetMinutes: -480, latitude: 37.7749, longitude: -122.4194 },
    lagna: "Simha", rashi: "Meena", nakshatra: "Uttara Bhadrapada", pada: 4, moon: lon(11, 14, 30, 37), manglik: "Partial",
  },
  { // PB: Lagna Dhanu 3.87°, Moon Mithun 11.36° Ardra 2, Mars Kanya 15.60° (10th from lagna, 4th from Moon).
    name: "Prince William, 21 Jun 1982 21:03 BST, London",
    input: { date: "1982-06-21", time: "21:03", utcOffsetMinutes: 60, latitude: 51.5172, longitude: -0.1731 },
    lagna: "Dhanu", rashi: "Mithuna", nakshatra: "Ardra", pada: 2, moon: lon(2, 11.36), manglik: "Partial",
  },
  { // AS (single source): Asc Sagittarius 28-01-37, Moon Leo 23-49-12 Purvaphalguni 4, Mars Aquarius 06-28-56 (3rd from lagna, 7th from Moon).
    name: "Taimur Ali Khan, 20 Dec 2016 08:49 IST, Mumbai",
    input: { date: "2016-12-20", time: "08:49", utcOffsetMinutes: 330, latitude: 18.967, longitude: 72.833 },
    lagna: "Dhanu", rashi: "Simha", nakshatra: "Purva Phalguni", pada: 4, moon: lon(4, 23, 49, 12), manglik: "Partial",
  },
];

for (const ref of CHARTS) {
  test(`chart: ${ref.name}`, () => {
    const chart = computeChart(ref.input);
    assert.equal(chart.lagna, rashi(ref.lagna), "lagna");
    assert.equal(chart.rashi, rashi(ref.rashi), "Moon sign");
    assert.equal(chart.nakshatra, ref.nakshatra, "nakshatra");
    assert.equal(chart.pada, ref.pada, "pada");
    assert.equal(chart.manglik, ref.manglik, "manglik");
    assert.ok(chart.moonLongitude !== null);
    // The task allows 0.5°; the published values are in fact reproduced to about 1 arc-minute.
    const diff = Math.abs(chart.moonLongitude - ref.moon);
    assert.ok(diff < 0.05, `Moon ${chart.moonLongitude.toFixed(3)}° vs published ${ref.moon.toFixed(3)}°`);
  });
}

test("chart: deterministic and offset-consistent", () => {
  const ist = { date: "1947-08-15", time: "00:00", utcOffsetMinutes: 330, latitude: 28.667, longitude: 77.217 };
  assert.deepEqual(computeChart(ist), computeChart({ ...ist }));
  // Same instant written as UTC (14 Aug 18:30) gives the same chart.
  assert.deepEqual(computeChart({ ...ist, date: "1947-08-14", time: "18:30", utcOffsetMinutes: 0 }), computeChart(ist));
});

test("chart: time of birth unknown", () => {
  const day = (date: string) => computeChart({ date, utcOffsetMinutes: 330, latitude: 28.61, longitude: 77.21 });

  // Moon in Karka all day, but it moves from Pushya into Ashlesha.
  assert.deepEqual(day("1947-08-15"), {
    rashi: rashi("Karka"), nakshatra: null, pada: null, manglik: null, lagna: null, moonLongitude: null,
  });
  // Moon changes sign during the day: nothing can be said.
  assert.deepEqual(day("1990-01-11"), {
    rashi: null, nakshatra: null, pada: null, manglik: null, lagna: null, moonLongitude: null,
  });
  // Moon in Mula from midnight to midnight: both known, pada not (it crosses several).
  assert.deepEqual(day("2001-06-07"), {
    rashi: rashi("Dhanu"), nakshatra: "Mula", pada: null, manglik: null, lagna: null, moonLongitude: null,
  });
  // null and empty string mean the same as leaving the time out.
  assert.deepEqual(computeChart({ date: "2001-06-07", time: null, utcOffsetMinutes: 330 }), day("2001-06-07"));
  assert.deepEqual(computeChart({ date: "2001-06-07", time: "", utcOffsetMinutes: 330 }), day("2001-06-07"));
  // The whole-day answer agrees with every timed chart of that day.
  for (const time of ["00:00", "06:30", "12:00", "18:45", "23:59"]) {
    const timed = computeChart({ date: "2001-06-07", time, utcOffsetMinutes: 330 });
    assert.equal(timed.nakshatra, "Mula");
    assert.equal(timed.rashi, rashi("Dhanu"));
  }
});

test("chart: time known but place unknown, and bad input", () => {
  const noPlace = computeChart({ date: "1947-08-15", time: "00:00", utcOffsetMinutes: 330 });
  assert.equal(noPlace.rashi, rashi("Karka"));
  assert.equal(noPlace.nakshatra, "Pushya");
  assert.equal(noPlace.pada, 1);
  assert.equal(noPlace.lagna, null);
  assert.equal(noPlace.manglik, null);
  assert.ok(noPlace.moonLongitude !== null);

  // Latitude without longitude is not a place.
  assert.equal(computeChart({ date: "1947-08-15", time: "00:00", utcOffsetMinutes: 330, latitude: 28.6 }).lagna, null);

  const empty = { rashi: null, nakshatra: null, pada: null, manglik: null, lagna: null, moonLongitude: null };
  assert.deepEqual(computeChart({ date: "2001-02-30", time: "10:00", utcOffsetMinutes: 330 }), empty);
  assert.deepEqual(computeChart({ date: "15/08/1947", utcOffsetMinutes: 330 }), empty);
  assert.deepEqual(computeChart({ date: "1947-08-15", time: "25:00", utcOffsetMinutes: 330 }), empty);
});

// ───────────────────────────── Guna milan ─────────────────────────────

const KEYS: KootaKey[] = ["varna", "vashya", "tara", "yoni", "grahaMaitri", "gana", "bhakoot", "nadi"];
type Example = {
  name: string;
  groom: [string, string];
  bride: [string, string];
  /** Published scores in koota order: varna, vashya, tara, yoni, graha maitri, gana, bhakoot, nadi. */
  published: number[];
  publishedTotal: number;
  /** Kootas where this module knowingly differs from that source, with the value the module gives. */
  differs?: Partial<Record<KootaKey, number>>;
};

const EXAMPLES: Example[] = [
  { // astrosage.com/magazine/virat-kohli-anushka-sharma-marriage-prediction.asp — 2/12 bhakoot, same nadi
    name: "AstroSage: Rohini/Vrishabha groom, Krittika/Mesha bride",
    groom: ["Vrishabha", "Rohini"], bride: ["Mesha", "Krittika"],
    published: [0, 2, 3, 2, 3, 0, 0, 0], publishedTotal: 10,
  },
  { // apiorigin.prokerala.com/reports/sample/guna-milan-en.pdf — 5/9 bhakoot
    name: "Prokerala sample report: Magha/Simha groom, Ashwini/Mesha bride",
    groom: ["Simha", "Magha"], bride: ["Mesha", "Ashwini"],
    published: [1, 0, 3, 2, 5, 1, 0, 8], publishedTotal: 20,
  },
  { // astrologyapi.com/developers/v1/vedic/match_ashtakoot_report (Vedic Rishi)
    name: "Vedic Rishi API sample: Magha/Simha groom, Mrigashira/Vrishabha bride",
    groom: ["Simha", "Magha"], bride: ["Vrishabha", "Mrigashira"],
    published: [1, 0, 1.5, 1, 0, 1, 7, 8], publishedTotal: 19.5,
  },
  { // rkastros.com/services/marriage-advisory/
    name: "RK Astros sample: Punarvasu/Mithuna groom, Uttara Bhadrapada/Meena bride",
    groom: ["Mithuna", "Punarvasu"], bride: ["Meena", "Uttara Bhadrapada"],
    published: [0, 0.5, 3, 2, 0.5, 6, 7, 8], publishedTotal: 27,
  },
  { // apiorigin.prokerala.com/spec/astrology.v2.yaml, /kundli-matching/advanced example — same nadi
    name: "Prokerala API example: both Uttara Bhadrapada/Meena",
    groom: ["Meena", "Uttara Bhadrapada"], bride: ["Meena", "Uttara Bhadrapada"],
    published: [1, 2, 3, 4, 5, 6, 7, 0], publishedTotal: 28,
  },
  { // same spec, KundliMatchingAdvancedResponse example — same nadi
    name: "Prokerala API example: both Purva Bhadrapada/Kumbha",
    groom: ["Kumbha", "Purva Bhadrapada"], bride: ["Kumbha", "Purva Bhadrapada"],
    published: [1, 2, 3, 4, 5, 6, 7, 0], publishedTotal: 28,
  },
  { // astrologyapi.com/docs/api-ref/118/match_making_detailed_report — same nadi
    name: "Vedic Rishi API sample: both Ashwini/Mesha",
    groom: ["Mesha", "Ashwini"], bride: ["Mesha", "Ashwini"],
    published: [1, 2, 3, 4, 5, 6, 7, 0], publishedTotal: 28,
  },
  { // astroma.co/kundali-matching — the high-scoring pair. The page gives Yoni 2 for Buffalo/Serpent;
    // every yoni matrix we could find (aaps.space, saravali, PyJHora) gives 1, so we score 33, not 34.
    name: "Astroma sample: Hasta/Kanya groom, Mrigashira/Mithuna bride",
    groom: ["Kanya", "Hasta"], bride: ["Mithuna", "Mrigashira"],
    published: [1, 2, 3, 2, 5, 6, 7, 8], publishedTotal: 34,
    differs: { yoni: 1 },
  },
  { // melooha.com/blogs/horoscope-matching-for-marriage-kundli-milan — 6/8 bhakoot and same nadi.
    // The page (an illustration, not calculator output) gives Vashya 2 for Manav/Chatushpada and Yoni 2
    // for Buffalo/Serpent; the tables used here give 1 and 1, so we score 14.5, not 16.5.
    name: "Melooha illustration: Swati/Tula groom, Rohini/Vrishabha bride",
    groom: ["Tula", "Swati"], bride: ["Vrishabha", "Rohini"],
    published: [0, 2, 1.5, 2, 5, 6, 0, 0], publishedTotal: 16.5,
    differs: { vashya: 1, yoni: 1 },
  },
  { // astrotalk.com/matchmaking/ashtakoot — gives Gana 0 for a Rakshasa groom with a Deva bride, where
    // Prokerala and Vedic Rishi (examples above) give 1; we follow those two, so 18.5, not 17.5.
    name: "AstroTalk sample: Chitra/Kanya groom, Shravana/Makara bride",
    groom: ["Kanya", "Chitra"], bride: ["Makara", "Shravana"],
    published: [1, 0.5, 3, 1, 4, 0, 0, 8], publishedTotal: 17.5,
    differs: { gana: 1 },
  },
];

for (const ex of EXAMPLES) {
  test(`guna milan: ${ex.name}`, () => {
    assert.equal(ex.published.reduce((a, b) => a + b, 0), ex.publishedTotal, "source is self-consistent");
    const result = gunaMilan(
      { rashi: rashi(ex.groom[0]), nakshatra: ex.groom[1] },
      { rashi: rashi(ex.bride[0]), nakshatra: ex.bride[1] },
    );
    assert.ok(result);
    assert.deepEqual(result.kootas.map((k) => k.key), KEYS);
    let expectedTotal = 0;
    KEYS.forEach((key, i) => {
      const expected = ex.differs?.[key] ?? ex.published[i];
      expectedTotal += expected;
      assert.equal(result.kootas[i].score, expected, key);
    });
    assert.equal(result.total, expectedTotal);
    if (!ex.differs) assert.equal(result.total, ex.publishedTotal);
  });
}

test("guna milan: Prokerala API example total (Shravana/Makara groom, Swati/Tula bride = 23)", () => {
  // apiorigin.prokerala.com/spec/astrology.v2.yaml prints only the total for this pair.
  const result = gunaMilan({ rashi: rashi("Makara"), nakshatra: "Shravana" }, { rashi: rashi("Tula"), nakshatra: "Swati" });
  assert.equal(result?.total, 23);
  assert.equal(result?.kootas[7].score, 0, "both Antya nadi");
});

test("guna milan: graha maitri follows the published 7 × 7 table", () => {
  // onlinejyotish.com/articles/marriage-matching/english/graha-maitri-kootam.php (symmetric).
  // One sign per lord: Sun Simha, Moon Karka, Mars Mesha, Mercury Mithuna, Jupiter Dhanu, Venus Vrishabha, Saturn Makara.
  const signs: [string, string][] = [
    ["Simha", "Magha"], ["Karka", "Pushya"], ["Mesha", "Ashwini"], ["Mithuna", "Ardra"],
    ["Dhanu", "Mula"], ["Vrishabha", "Rohini"], ["Makara", "Shravana"],
  ];
  const table = [
    [5, 5, 5, 4, 5, 0, 0],
    [5, 5, 4, 1, 4, 0.5, 0.5],
    [5, 4, 5, 0.5, 5, 3, 0.5],
    [4, 1, 0.5, 5, 0.5, 5, 4],
    [5, 4, 5, 0.5, 5, 0.5, 3],
    [0, 0.5, 3, 5, 0.5, 5, 5],
    [0, 0.5, 0.5, 4, 3, 5, 5],
  ];
  signs.forEach(([gr, gn], i) => signs.forEach(([br, bn], j) => {
    const result = gunaMilan({ rashi: rashi(gr), nakshatra: gn }, { rashi: rashi(br), nakshatra: bn });
    assert.equal(result?.kootas[4].score, table[i][j], `${gr} / ${br}`);
  }));
});

/** Every consistent (rashi, nakshatra) placement: 36 of them, since 9 nakshatras straddle two signs. */
const PLACEMENTS = RASHI_NAMES.flatMap((r) =>
  NAKSHATRA_NAMES.filter((n) => gunaMilan({ rashi: r, nakshatra: n }, { rashi: r, nakshatra: n })).map((n) => ({ rashi: r, nakshatra: n })),
);

test("guna milan: properties over every pair", () => {
  assert.equal(PLACEMENTS.length, 36);
  const maxes = [1, 2, 3, 4, 5, 6, 7, 8];
  let best = 0;
  for (const groom of PLACEMENTS) {
    for (const bride of PLACEMENTS) {
      const result = gunaMilan(groom, bride);
      assert.ok(result);
      assert.deepEqual(result, gunaMilan({ ...groom }, { ...bride }), "deterministic");
      assert.equal(result.max, 36);
      assert.deepEqual(result.kootas.map((k) => k.max), maxes);
      assert.equal(result.total, result.kootas.reduce((sum, k) => sum + k.score, 0));
      assert.ok(result.total >= 0 && result.total <= 36);
      for (const k of result.kootas) assert.ok(k.score >= 0 && k.score <= k.max, `${k.key} ${k.score}`);
      // The symmetric kootas do not depend on who is the groom.
      const swapped = gunaMilan(bride, groom);
      assert.ok(swapped);
      for (const i of [2, 3, 4, 6, 7]) assert.equal(result.kootas[i].score, swapped.kootas[i].score, KEYS[i]);
      best = Math.max(best, result.total);
    }
  }
  assert.equal(best, 36, "a full score is reachable");
});

test("guna milan: unknown or inconsistent input", () => {
  const ok = { rashi: rashi("Mesha"), nakshatra: "Ashwini" };
  assert.equal(gunaMilan({ rashi: "Aries", nakshatra: "Ashwini" }, ok), null);
  assert.equal(gunaMilan(ok, { rashi: rashi("Mesha"), nakshatra: "Ashvini" }), null);
  assert.equal(gunaMilan(ok, { rashi: "", nakshatra: "" }), null);
  // Rohini lies wholly in Vrishabha.
  assert.equal(gunaMilan(ok, { rashi: rashi("Mesha"), nakshatra: "Rohini" }), null);
  assert.equal(gunaMilan({ rashi: rashi("Mithuna"), nakshatra: "Rohini" }, ok), null);
  // Krittika pada 1 is in Mesha, padas 2–4 in Vrishabha: both are accepted, and the rashi given decides.
  const inMesha = gunaMilan(ok, { rashi: rashi("Mesha"), nakshatra: "Krittika" });
  const inVrishabha = gunaMilan(ok, { rashi: rashi("Vrishabha"), nakshatra: "Krittika" });
  assert.ok(inMesha && inVrishabha);
  assert.equal(inMesha.kootas[6].score, 7, "same sign");
  assert.equal(inVrishabha.kootas[6].score, 0, "2/12");
  assert.equal(gunaMilan(ok, { rashi: rashi("Mithuna"), nakshatra: "Krittika" }), null);
});
