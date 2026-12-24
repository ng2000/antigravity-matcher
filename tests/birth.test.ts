import assert from "node:assert/strict";
import { test } from "node:test";
import { BIRTH_BANDS, normaliseBirth, parentBand, parseBand, to24h } from "../src/lib/birth";
import { bandChart, chartFor, dayParts, findChange } from "../src/lib/birth-chart";
import { computeChart } from "../src/lib/horoscope";
import { calculateHoroscope } from "../src/lib/horoscope-fill";
import type { Lookup } from "../src/lib/places";

const IST = 330;
const pair = (date: string, time: string) => {
  const c = computeChart({ date, time, utcOffsetMinutes: IST });
  return `${c.rashi}|${c.nakshatra}`;
};
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const none: Lookup = async () => [];

/** The first date from `from` whose parts of the range satisfy `wanted`. */
function dateWith(from: string, start: number, end: number, wanted: (parts: ReturnType<typeof dayParts>) => boolean) {
  const day = new Date(`${from}T00:00:00Z`);
  for (let i = 0; i < 400; i++, day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    const parts = dayParts(date, IST, start, end);
    if (wanted(parts)) return { date, parts };
  }
  throw new Error("no such date");
}

test("12-hour times", () => {
  assert.equal(to24h(12, 0, "AM"), "00:00");
  assert.equal(to24h(12, 0, "PM"), "12:00");
  assert.equal(to24h(0, 5, null), "00:05");
  assert.equal(to24h(18, 30, null), "18:30");
});

test("a band ending at 24:00 is calculated at 23:59", () => {
  for (let d = 1; d <= 20; d++) {
    const date = `1996-03-${String(d).padStart(2, "0")}`;
    const night = bandChart(date, "20:00-24:00", IST);
    const same = pair(date, "20:00") === pair(date, "23:59");
    assert.ok(night.parts.length >= 1);
    if (same) assert.equal(`${night.rashi}|${night.nakshatra}`, pair(date, "23:59"));
  }
});

test("a value is kept only when both ends agree, and each side of the change settles both", () => {
  const { date, parts } = dateWith("1996-03-01", 240, 480, (p) => p.length === 2);
  const whole = bandChart(date, "04:00-08:00", IST);
  const [a, b] = [computeChart({ date, time: "04:00", utcOffsetMinutes: IST }), computeChart({ date, time: "08:00", utcOffsetMinutes: IST })];
  assert.equal(whole.rashi, a.rashi === b.rashi ? a.rashi : null);
  assert.equal(whole.nakshatra, a.nakshatra === b.nakshatra ? a.nakshatra : null);
  const at = findChange(date, IST, 240, 480)!;
  assert.equal(parts[0].end, clock(at));
  assert.equal(pair(date, clock(at - 1)), pair(date, "04:00"));
  assert.notEqual(pair(date, clock(at)), pair(date, "04:00"));
  assert.equal(parts[0].band, `04:00-${clock(at - 1)}`);
  assert.equal(parts[1].band, `${clock(at + 1)}-08:00`);
  for (const part of parts) {
    const narrowed = bandChart(date, part.band, IST);
    assert.equal(narrowed.rashi, part.rashi);
    assert.equal(narrowed.nakshatra, part.nakshatra);
  }
});

test("rough and unknown times never give manglik", () => {
  const pune = { latitude: 18.52, longitude: 73.86, timeZone: "Asia/Kolkata" };
  for (const status of ["ROUGH", "UNKNOWN"]) {
    const result = chartFor({ dateOfBirth: "1995-05-05", status, band: status === "ROUGH" ? "04:00-08:00" : null }, pune);
    assert.equal(result.manglik, null);
    assert.equal(result.notes[0].code, "manglik-needs-time");
    assert.ok(result.rashi);
  }
  const exact = chartFor({ dateOfBirth: "1995-05-05", status: "EXACT", time: "06:45" }, pune);
  assert.ok(exact.manglik);
  assert.deepEqual(exact.notes, []);
  assert.equal(chartFor({ dateOfBirth: "1995-05-05", status: "EXACT", time: "06:45" }, null).notes[0].code, "manglik-needs-place");
});

test("unknown time with no place holds for the whole day", () => {
  const whole = computeChart({ date: "1995-05-05", time: null, utcOffsetMinutes: IST });
  const result = chartFor({ dateOfBirth: "1995-05-05", status: "UNKNOWN" }, null);
  assert.equal(result.rashi, whole.rashi);
  assert.equal(result.nakshatra, whole.nakshatra);
  assert.equal(result.used.timeZone, "Indian time");
  assert.ok(result.parts.length > 1);
  assert.equal(result.split, null);
});

test("every seventh day, 1970 to 2005", () => {
  let days = 0, settledDays = 0, bands = 0, settledBands = 0;
  for (const day = new Date("1970-01-01T00:00:00Z"); day.getUTCFullYear() <= 2005; day.setUTCDate(day.getUTCDate() + 7)) {
    const date = day.toISOString().slice(0, 10);
    const parts = dayParts(date, IST);
    days++;
    if (parts.length === 1) settledDays++;
    assert.ok(parts.length <= 4, date);
    assert.equal(parts[0].start, "00:00");
    assert.equal(parts[parts.length - 1].end, "24:00");
    parts.slice(1).forEach((part, i) => assert.equal(part.start, parts[i].end, date));
    for (const part of parts) {
      const chosen = bandChart(date, part.band, IST);
      assert.equal(chosen.rashi, part.rashi, `${date} ${part.band}`);
      assert.equal(chosen.nakshatra, part.nakshatra, `${date} ${part.band}`);
    }
    for (const band of BIRTH_BANDS) {
      const found = bandChart(date, band.value, IST);
      bands++;
      assert.ok(found.parts.length <= 2, `${date} ${band.value}`);
      if (found.rashi && found.nakshatra) settledBands++;
    }
  }
  assert.ok(settledBands / bands > 0.7 && settledBands / bands < 0.86, String(settledBands / bands));
  assert.ok(settledDays / days < 0.1, String(settledDays / days));
});

test("a change within two minutes of an edge asks nothing", () => {
  const { date, parts } = dateWith("1996-03-01", 240, 480, (p) => p.length === 2);
  const at = minutes(parts[0].end);
  for (const [from, to] of [[at - 2, at + 120], [at - 120, at + 1], [at - 1, at + 1]]) {
    const near = dayParts(date, IST, from, to);
    assert.equal(near.length, 1);
    const range = parseBand(near[0].band)!;
    assert.ok(range.start < range.end);
  }
  assert.equal(dayParts(date, IST, at - 2, at + 120)[0].nakshatra, parts[1].nakshatra);
  assert.equal(dayParts(date, IST, at - 120, at + 1)[0].nakshatra, parts[0].nakshatra);
});

test("a narrowed band keeps its named part and is reset by a new date", () => {
  assert.equal(parentBand("04:00-05:39"), "04:00-08:00");
  const current = { dateOfBirth: "1996-03-14", birthTimeStatus: "ROUGH", birthTimeBand: "04:00-05:39" };
  assert.deepEqual(normaliseBirth(current, { dateOfBirth: "1996-03-15" }), { ok: true, data: { birthTimeBand: "04:00-08:00" } });
});

test("a place outside India that cannot be found gives no rashi", async () => {
  const { data, result } = await calculateHoroscope(
    { dateOfBirth: "1995-05-05", birthTimeStatus: "EXACT", birthTime: "06:45", birthPlace: "Salem, Oregon, United States", birthPlaceCountry: "US" },
    { lookup: none }
  );
  assert.deepEqual([data.rashi, data.nakshatra, data.manglik, data.birthLat, data.birthTz], [null, null, null, null, null]);
  assert.deepEqual(result.notes, [{ code: "foreign-place-not-found", place: "Salem, United States" }]);
});

test("the answers, and older callers that send only a time", async () => {
  const birth = { dateOfBirth: "1995-05-05", birthPlace: "Sangamner" };
  const exact = await calculateHoroscope({ ...birth, birthTime: "06:45" }, { lookup: none });
  assert.ok(exact.data.rashi && exact.data.manglik);
  assert.ok(exact.data.birthLat && exact.data.birthLng && exact.data.birthTz === "Asia/Kolkata");
  const rough = await calculateHoroscope({ ...birth, birthTimeStatus: "ROUGH", birthTimeBand: "04:00-08:00" }, { lookup: none });
  assert.equal(rough.data.manglik, null);
  const unknown = await calculateHoroscope({ dateOfBirth: "1995-05-05", birthTimeStatus: "UNKNOWN" }, { lookup: none });
  assert.ok(unknown.data.rashi);
  assert.equal(unknown.data.manglik, null);
  const unused = await calculateHoroscope({ ...birth, birthTimeStatus: "NOT_USED" }, { lookup: none });
  assert.deepEqual([unused.data.rashi, unused.data.birthLat], [null, null]);
  const nothing = await calculateHoroscope({ dateOfBirth: "1995-05-05" }, { lookup: none });
  assert.equal(nothing.data.rashi, null);
  assert.deepEqual(normaliseBirth({}, { birthTime: "06:45" }), { ok: true, data: { birthTimeStatus: "EXACT", birthTime: "06:45", birthTimeBand: null } });
  const cleared = normaliseBirth({ birthTimeStatus: "EXACT", birthTime: "06:45" }, { birthTime: null });
  assert.equal(cleared.ok && cleared.data.birthTimeStatus, "UNKNOWN");
});
