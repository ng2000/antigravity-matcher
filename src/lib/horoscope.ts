/**
 * Vedic (sidereal, Lahiri) horoscope basics and Ashtakoot guna milan.
 *
 * Pure calculation: no I/O, no network, no clock. Planet positions come from
 * `astronomy-engine` (MIT, pure JS).
 *
 * The koota tables below were each checked against at least two published
 * sources; the sources and the places where they disagree are listed next to
 * each table and in tests/horoscope.test.ts.
 */
import * as Astronomy from "astronomy-engine";
import { NAKSHATRAS, RASHIS } from "./constants";

export const RASHI_NAMES: readonly string[] = RASHIS;
export const NAKSHATRA_NAMES: readonly string[] = NAKSHATRAS;

const NAKSHATRA_SPAN = 360 / 27; // 13°20'
const PADA_SPAN = NAKSHATRA_SPAN / 4; // 3°20'
const DEG = Math.PI / 180;

const norm360 = (x: number) => ((x % 360) + 360) % 360;

// ───────────────────────────── Ayanamsa ─────────────────────────────

/**
 * Mean Lahiri (Chitrapaksha) ayanamsa in degrees for a Terrestrial Time given
 * in days since J2000.0.
 *
 * Anchor: 23°51'25.532" at J2000.0. That is the value the Indian Astronomical
 * Ephemeris prints (IAE 2019: 23°51'25.53") and what Swiss Ephemeris
 * SE_SIDM_LAHIRI reproduces from the official definition (23°15'00.658" true
 * on 21 March 1956, 0h TT) — see "Lahiri ayanamsha" in
 * https://www.astro.com/swisseph/swisseph.htm. It grows with the general
 * precession in longitude (IAU 2006: 5028.796195"/century + 1.1054348" T²),
 * about 50.29" a year.
 *
 * This is the MEAN ayanamsa: it goes with longitudes measured from the mean
 * equinox of date. Longitudes from the true equinox need nutation in longitude
 * added as well — see `trueAyanamsa`. (The often-quoted "23°51'11" at J2000"
 * is that true value: the mean value plus the −14" nutation of that day.)
 */
export function lahiriAyanamsa(ttDaysSinceJ2000: number): number {
  const T = ttDaysSinceJ2000 / 36525;
  return 23 + 51 / 60 + 25.5324 / 3600 + (5028.796195 * T + 1.1054348 * T * T) / 3600;
}

/** Ayanamsa to subtract from a longitude referred to the TRUE equinox of date. */
function trueAyanamsa(time: Astronomy.AstroTime): number {
  return lahiriAyanamsa(time.tt) + Astronomy.e_tilt(time).dpsi / 3600; // dpsi is in arcseconds
}

// ───────────────────────────── Positions ─────────────────────────────

/**
 * Sidereal longitude of a geocentric J2000-equatorial (EQJ) vector.
 *
 * astronomy-engine returns vectors on the J2000 mean equator. `Ecliptic()`
 * precesses and nutates them to the TRUE ecliptic and equinox OF DATE, so the
 * matching ayanamsa is the true one (mean + nutation). Mixing a J2000
 * longitude with an of-date ayanamsa would be wrong by 50" for every year
 * away from 2000 (over a degree for a 1925 birth).
 */
function siderealLongitude(eqj: Astronomy.Vector, time: Astronomy.AstroTime): number {
  return norm360(Astronomy.Ecliptic(eqj).elon - trueAyanamsa(time));
}

const moonLongitudeAt = (time: Astronomy.AstroTime) => siderealLongitude(Astronomy.GeoMoon(time), time);

// Apparent geocentric position (light-time and aberration corrected), as ephemerides print it.
const marsLongitudeAt = (time: Astronomy.AstroTime) =>
  siderealLongitude(Astronomy.GeoVector(Astronomy.Body.Mars, time, true), time);

/**
 * Sidereal longitude of the ascendant: the ecliptic point rising on the
 * eastern horizon. tan(asc) = cos θ / −(sin θ cos ε + tan φ sin ε), with θ the
 * local apparent sidereal time, ε the true obliquity and φ the latitude.
 * Both θ and ε refer to the true equinox of date, so the true ayanamsa applies.
 */
function ascendantAt(time: Astronomy.AstroTime, latitude: number, longitude: number): number {
  const theta = (Astronomy.SiderealTime(time) * 15 + longitude) * DEG;
  const eps = Astronomy.e_tilt(time).tobl * DEG;
  const phi = latitude * DEG;
  const tropical = Math.atan2(Math.cos(theta), -(Math.sin(theta) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / DEG;
  return norm360(tropical - trueAyanamsa(time));
}

const signOf = (longitude: number) => Math.floor(norm360(longitude) / 30) % 12;
const nakshatraOf = (longitude: number) => Math.floor(norm360(longitude) / NAKSHATRA_SPAN) % 27;
const padaOf = (longitude: number) => (Math.floor(norm360(longitude) / PADA_SPAN) % 4) + 1;

// ───────────────────────────── Chart ─────────────────────────────

export type ChartInput = {
  /** Local civil date of birth, YYYY-MM-DD. */
  date: string;
  /** Local clock time of birth, HH:MM (24h). Missing = time of birth unknown. */
  time?: string | null;
  /** Offset of that local clock from UTC in minutes, east positive (IST = 330). */
  utcOffsetMinutes: number;
  /** Degrees, north positive. */
  latitude?: number;
  /** Degrees, east positive. */
  longitude?: number;
};

export type Chart = {
  rashi: string | null;
  nakshatra: string | null;
  pada: number | null;
  manglik: "Yes" | "No" | "Partial" | null;
  lagna: string | null;
  /** Sidereal (Lahiri) longitude of the Moon in degrees, 0 = start of Mesha. Null when the time is unknown. */
  moonLongitude: number | null;
};

const EMPTY_CHART: Chart = { rashi: null, nakshatra: null, pada: null, manglik: null, lagna: null, moonLongitude: null };

/** Local civil date/time → the instant, or null if the strings are not a real date/time. */
function toInstant(date: string, hour: number, minute: number, utcOffsetMinutes: number): Astronomy.AstroTime | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m || !Number.isFinite(utcOffsetMinutes)) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = new Date(0);
  utc.setUTCFullYear(y, mo - 1, d); // unlike Date.UTC, does not remap years 0–99
  utc.setUTCHours(hour, minute, 0, 0);
  // Reject dates that rolled over (2001-02-30).
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d) return null;
  return Astronomy.MakeTime(new Date(utc.getTime() - utcOffsetMinutes * 60_000));
}

function parseTime(time: string): [number, number] | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time.trim());
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h <= 23 && min <= 59 ? [h, min] : null;
}

/** Houses that make Mars a dosha, counted from the reference sign (whole-sign houses). */
const MANGLIK_HOUSES = [1, 2, 4, 7, 8, 12];
const houseFrom = (referenceSign: number, sign: number) => ((sign - referenceSign + 12) % 12) + 1;

export function computeChart(input: ChartInput): Chart {
  const hasTime = typeof input.time === "string" && input.time.trim() !== "";

  if (!hasTime) {
    // Time unknown: the Moon moves ~13° (about one nakshatra) a day, so only
    // report what holds for the whole local day.
    const start = toInstant(input.date, 0, 0, input.utcOffsetMinutes);
    const end = toInstant(input.date, 23, 59, input.utcOffsetMinutes);
    if (!start || !end) return EMPTY_CHART;
    const a = moonLongitudeAt(start);
    const b = moonLongitudeAt(end);
    const sameNakshatra = nakshatraOf(a) === nakshatraOf(b);
    return {
      ...EMPTY_CHART,
      rashi: signOf(a) === signOf(b) ? RASHI_NAMES[signOf(a)] : null,
      nakshatra: sameNakshatra ? NAKSHATRA_NAMES[nakshatraOf(a)] : null,
      pada: sameNakshatra && padaOf(a) === padaOf(b) ? padaOf(a) : null,
    };
  }

  const hm = parseTime(input.time as string);
  const instant = hm && toInstant(input.date, hm[0], hm[1], input.utcOffsetMinutes);
  if (!instant) return EMPTY_CHART;

  const moon = moonLongitudeAt(instant);
  const chart: Chart = {
    rashi: RASHI_NAMES[signOf(moon)],
    nakshatra: NAKSHATRA_NAMES[nakshatraOf(moon)],
    pada: padaOf(moon),
    manglik: null,
    lagna: null,
    moonLongitude: moon,
  };

  const { latitude, longitude } = input;
  const hasPlace =
    typeof latitude === "number" && typeof longitude === "number" &&
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) < 90 && Math.abs(longitude) <= 180;
  if (!hasPlace) return chart; // lagna, and so Manglik, need the place

  const lagnaSign = signOf(ascendantAt(instant, latitude, longitude));
  const marsSign = signOf(marsLongitudeAt(instant));
  chart.lagna = RASHI_NAMES[lagnaSign];

  // Manglik (Mangal / Kuja dosha) rule used here:
  //   Mars in house 1, 2, 4, 7, 8 or 12 counted from the LAGNA sign  → "Yes"
  //   otherwise, Mars in one of those houses counted from the MOON sign → "Partial"
  //   otherwise → "No"
  // Whole-sign houses. Traditions differ: many North-Indian astrologers leave
  // out the 2nd house, some South-Indian ones count from Venus as well, and
  // there are many cancellation rules (Mars in own sign, age over 28, …).
  // None of those are applied.
  if (MANGLIK_HOUSES.includes(houseFrom(lagnaSign, marsSign))) chart.manglik = "Yes";
  else if (MANGLIK_HOUSES.includes(houseFrom(signOf(moon), marsSign))) chart.manglik = "Partial";
  else chart.manglik = "No";

  return chart;
}

// ───────────────────────────── Guna milan ─────────────────────────────

export type KootaKey = "varna" | "vashya" | "tara" | "yoni" | "grahaMaitri" | "gana" | "bhakoot" | "nadi";
export type Koota = { key: KootaKey; label: string; score: number; max: number };
export type GunaMilan = { total: number; max: 36; kootas: Koota[] };
export type MoonPlacement = { rashi: string; nakshatra: string };

/** Can any part of this nakshatra fall in this rashi? (Krittika: Mesha and Vrishabha, …) */
function nakshatraInRashi(nakshatra: number, rashi: number): boolean {
  const start = nakshatra * NAKSHATRA_SPAN;
  const end = start + NAKSHATRA_SPAN;
  return start < (rashi + 1) * 30 - 1e-9 && end > rashi * 30 + 1e-9;
}

// Varna (1). Rank by the element of the Moon sign: water = Brahmin (4),
// fire = Kshatriya (3), earth = Vaishya (2), air = Shudra (1). One point when
// the groom's varna is equal to or higher than the bride's.
const VARNA_RANK = [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4];

// Vashya (2). Group of the Moon sign: 0 Chatushpada (quadruped), 1 Manav
// (human), 2 Jalchar (water), 3 Vanchar (wild), 4 Keet (insect).
// Mesha, Vrishabha → Chatushpada; Mithuna, Kanya, Tula, Kumbha → Manav;
// Karka, Meena → Jalchar; Simha → Vanchar; Vrishchika → Keet.
// Dhanu is Manav in its first 15° and Chatushpada after; Makara is Chatushpada
// in its first 15° and Jalchar after. We only know the nakshatra, not the
// degree, so the half is inferred from it: Mula → Manav; Purva Ashadha
// (13°20'–26°40' Dhanu, all but its first 1°40' in the second half) and
// Uttara Ashadha → Chatushpada; Shravana (10°–23°20' Makara, mostly second
// half) and Dhanishta → Jalchar. A Moon in the first 1°40' of Purva Ashadha or
// the first 5° of Shravana is therefore put in the other half.
function vashyaGroup(rashi: number, nakshatra: number): number {
  if (rashi === 8) return nakshatra === 18 ? 1 : 0;
  if (rashi === 9) return nakshatra === 20 ? 0 : 2;
  return [0, 0, 1, 2, 3, 1, 1, 4, -1, -1, 1, 2][rashi];
}
// VASHYA_SCORE[groom][bride]. Published tables disagree more here than for any
// other koota (astrotalk, onlinejyotish, astroyogi, astrobix, aaps.space and
// saravali all print different grids, and label the axes inconsistently).
// This is the variant attributed to Charak's "Elements of Vedic Astrology",
// which every source agrees with on the diagonal and on most other cells, with
// the axes fixed by what the Prokerala and Vedic Rishi (astrologyapi.com)
// calculators actually output: Vanchar groom + Chatushpada bride = 0,
// Manav + Jalchar = ½. Least certain cell: Chatushpada groom + Vanchar bride
// (½ here; 0 in astrotalk and onlinejyotish, 1½ in astroyogi).
const VASHYA_SCORE = [
  [2, 1, 1, 0.5, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0, 0, 0, 2, 0],
  [1, 1, 1, 0, 2],
];

// Tara (3). Count from one birth star to the other (inclusive) and take the
// remainder by 9: 3 (Vipat), 5 (Pratyari) and 7 (Naidhana) are bad. (One
// source, astrotalk, also counts 1, Janma, as bad; the calculators do not.) Done in
// both directions, 1.5 points for each good direction.
const taraGood = (from: number, to: number) => ![3, 5, 7].includes((((to - from + 27) % 27) + 1) % 9);

// Yoni (4). Animal of each nakshatra, then a 14 × 14 table.
// 0 Horse, 1 Elephant, 2 Sheep, 3 Serpent, 4 Dog, 5 Cat, 6 Rat, 7 Cow,
// 8 Buffalo, 9 Tiger, 10 Deer, 11 Monkey, 12 Mongoose, 13 Lion.
const YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
// Symmetric. 4 same animal, 3 friendly, 2 neutral, 1 unfriendly, 0 sworn
// enemies (horse–buffalo, elephant–lion, sheep–monkey, serpent–mongoose,
// dog–deer, cat–rat, cow–tiger). Same grid on aaps.space, saravali.github.io
// and in PyJHora; they differ only on Horse–Deer (3 here, the majority; 1 in
// PyJHora) and Buffalo–Lion (1 here; 2 in one half of saravali's table).
const YONI_SCORE = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

// Graha maitri (5). Natural (naisargika) friendship between the lords of the
// two Moon signs, from Brihat Parashara Hora Shastra.
type Planet = "Sun" | "Moon" | "Mars" | "Mercury" | "Jupiter" | "Venus" | "Saturn";
const RASHI_LORD: Planet[] = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];
const FRIENDSHIP: Record<Planet, { friends: Planet[]; enemies: Planet[] }> = {
  Sun: { friends: ["Moon", "Mars", "Jupiter"], enemies: ["Venus", "Saturn"] },
  Moon: { friends: ["Sun", "Mercury"], enemies: [] },
  Mars: { friends: ["Sun", "Moon", "Jupiter"], enemies: ["Mercury"] },
  Mercury: { friends: ["Sun", "Venus"], enemies: ["Moon"] },
  Jupiter: { friends: ["Sun", "Moon", "Mars"], enemies: ["Mercury", "Venus"] },
  Venus: { friends: ["Mercury", "Saturn"], enemies: ["Sun", "Moon"] },
  Saturn: { friends: ["Mercury", "Venus"], enemies: ["Sun", "Moon", "Mars"] },
};
/** +1 friend, 0 neutral, −1 enemy: how `a` regards `b`. */
const regard = (a: Planet, b: Planet) =>
  FRIENDSHIP[a].friends.includes(b) ? 1 : FRIENDSHIP[a].enemies.includes(b) ? -1 : 0;
function grahaMaitriScore(a: Planet, b: Planet): number {
  if (a === b) return 5;
  const [lo, hi] = [regard(a, b), regard(b, a)].sort((x, y) => x - y);
  if (lo === 1) return 5; // mutual friends
  if (lo === 0) return hi === 1 ? 4 : 3; // friend + neutral, or both neutral
  return hi === 1 ? 1 : hi === 0 ? 0.5 : 0; // enemy + friend / neutral / enemy
}

// Gana (6). 0 = Deva, 1 = Manushya, 2 = Rakshasa, by nakshatra.
const GANA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
// GANA_SCORE[groom][bride]. Not symmetric. Sources disagree on which way round
// it goes: onlinejyotish prints the transpose of this, astrotalk a symmetric
// table (5 and 1 both ways). This orientation is the one the Prokerala and
// Vedic Rishi calculators output (Rakshasa groom + Deva bride = 1, Deva groom
// + Manushya bride = 6).
const GANA_SCORE = [
  [6, 6, 0],
  [5, 6, 0],
  [1, 0, 6],
];

// Bhakoot (7). Position of one Moon sign counted from the other: 2/12, 5/9
// and 6/8 score 0, everything else (1/1, 3/11, 4/10, 7/7) scores 7.
const bhakootScore = (a: number, b: number) => ([1, 4, 5, 7, 8, 11].includes((b - a + 12) % 12) ? 0 : 7);

// Nadi (8). 0 = Adi, 1 = Madhya, 2 = Antya, by nakshatra (the 1-2-3-3-2-1
// zig-zag). Same nadi = 0, different = 8.
const NADI = [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2];

/**
 * North-Indian Ashtakoot guna milan out of 36. Plain scores only: no dosha
 * cancellation ("parihara") rules are applied. Returns null when a name is not
 * recognised or the nakshatra cannot fall in the given rashi.
 */
export function gunaMilan(groom: MoonPlacement, bride: MoonPlacement): GunaMilan | null {
  const gr = RASHI_NAMES.indexOf(groom?.rashi);
  const gn = NAKSHATRA_NAMES.indexOf(groom?.nakshatra);
  const br = RASHI_NAMES.indexOf(bride?.rashi);
  const bn = NAKSHATRA_NAMES.indexOf(bride?.nakshatra);
  if (gr < 0 || gn < 0 || br < 0 || bn < 0) return null;
  if (!nakshatraInRashi(gn, gr) || !nakshatraInRashi(bn, br)) return null;

  const kootas: Koota[] = [
    { key: "varna", label: "Varna", max: 1, score: VARNA_RANK[gr] >= VARNA_RANK[br] ? 1 : 0 },
    { key: "vashya", label: "Vashya", max: 2, score: VASHYA_SCORE[vashyaGroup(gr, gn)][vashyaGroup(br, bn)] },
    { key: "tara", label: "Tara", max: 3, score: (taraGood(bn, gn) ? 1.5 : 0) + (taraGood(gn, bn) ? 1.5 : 0) },
    { key: "yoni", label: "Yoni", max: 4, score: YONI_SCORE[YONI[gn]][YONI[bn]] },
    { key: "grahaMaitri", label: "Graha Maitri", max: 5, score: grahaMaitriScore(RASHI_LORD[gr], RASHI_LORD[br]) },
    { key: "gana", label: "Gana", max: 6, score: GANA_SCORE[GANA[gn]][GANA[bn]] },
    { key: "bhakoot", label: "Bhakoot", max: 7, score: bhakootScore(gr, br) },
    { key: "nadi", label: "Nadi", max: 8, score: NADI[gn] === NADI[bn] ? 0 : 8 },
  ];
  return { total: kootas.reduce((sum, k) => sum + k.score, 0), max: 36, kootas };
}
