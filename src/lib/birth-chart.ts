/**
 * What can be worked out from a birth answer, built only on computeChart() from horoscope.ts.
 * Server side: only horoscope-fill.ts and the tests import it, so the astronomy library never
 * reaches a client bundle. The shapes screens read are in birth.ts.
 */
import { parseBand, type DayPart, type HoroscopeNote, type HoroscopeResult } from "./birth";
import { computeChart } from "./horoscope";
import { INDIA_TIME_ZONE, utcOffsetMinutes, type Place } from "./places";

const DAY = 24 * 60;
/** A change this close to either end is not asked about: a side that short is not worth a question. */
const EDGE_MINUTES = 2;

const two = (n: number) => String(n).padStart(2, "0");
const clock = (minutes: number) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;

/** Rashi and nakshatra at a minute of the local day. The day's end is read at 23:59. */
function moonAt(date: string, offset: number, minute: number) {
  const chart = computeChart({ date, time: clock(Math.min(minute, DAY - 1)), utcOffsetMinutes: offset });
  return { rashi: chart.rashi, nakshatra: chart.nakshatra };
}

const pairAt = (date: string, offset: number, minute: number) => {
  const moon = moonAt(date, offset, minute);
  return `${moon.rashi}|${moon.nakshatra}`;
};

/**
 * The first minute after `from`, up to `to`, at which the Moon's sign or star differs from what it
 * was at `from`, or null when it does not change. The Moon only moves forward, so halving works.
 */
export function findChange(date: string, offset: number, from: number, to: number): number | null {
  const first = pairAt(date, offset, from);
  if (pairAt(date, offset, to) === first) return null;
  let [low, high] = [from, to];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (pairAt(date, offset, middle) === first) low = middle;
    else high = middle;
  }
  return high;
}

/** The stretches of `from` to `to` (minutes) with one rashi and nakshatra each. They leave no gap. */
export function dayParts(date: string, offset: number, from = 0, to = DAY): DayPart[] {
  const last = Math.min(to, DAY - 1);
  const cuts: number[] = [];
  for (let at = findChange(date, offset, from, last); at !== null; at = findChange(date, offset, at, last)) cuts.push(at);
  const edges = [from, ...cuts.filter((at) => at - from > EDGE_MINUTES && to - at > EDGE_MINUTES), to];
  return edges.slice(0, -1).flatMap((start, i) => {
    const end = edges[i + 1];
    // The middle of the stretch lies on the longer side of any change left out at an edge.
    const { rashi, nakshatra } = moonAt(date, offset, (start + end) >> 1);
    if (!rashi || !nakshatra) return [];
    const band = `${clock(i === 0 ? start : start + 1)}-${clock(i === edges.length - 2 ? end : end - 1)}`;
    return [{ start: clock(start), end: clock(end), band, rashi, nakshatra }];
  });
}

/** The value the parts share, or null when they disagree. */
function agreed(parts: DayPart[], key: "rashi" | "nakshatra"): string | null {
  return parts.length && parts.every((part) => part[key] === parts[0][key]) ? parts[0][key] : null;
}

/** What holds for the whole of a band: each value is kept only when both ends agree. */
export function bandChart(date: string, band: string, offset: number) {
  const range = parseBand(band);
  const parts = range ? dayParts(date, offset, range.start, range.end) : [];
  return { rashi: agreed(parts, "rashi"), nakshatra: agreed(parts, "nakshatra"), parts };
}

export interface ChartBirth {
  dateOfBirth: string;
  status: string | null;
  time?: string | null;
  band?: string | null;
  /** The place as typed, for the reasons. */
  placeText?: string | null;
  outsideIndia?: boolean;
}

/** "Salem, United States" from "Salem, Oregon, United States". */
function shortName(text: string, outsideIndia: boolean): string {
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  return outsideIndia && parts.length > 1 ? `${parts[0]}, ${parts[parts.length - 1]}` : parts[0] ?? "";
}

/** Rashi, nakshatra and manglik for one birth answer and the place it resolved to. */
export function chartFor(birth: ChartBirth, place: Place | null): HoroscopeResult {
  const { dateOfBirth: date, status } = birth;
  const placeText = birth.placeText?.trim() || null;
  const lost = Boolean(birth.outsideIndia && placeText && !place);
  const zone = place?.timeZone ?? INDIA_TIME_ZONE;
  const time = status === "EXACT" ? birth.time ?? null : null;
  const band = status === "ROUGH" || status === "UNKNOWN" ? birth.band ?? null : null;
  const result: HoroscopeResult = {
    rashi: null,
    nakshatra: null,
    manglik: null,
    used: { status, date, time, band, place: placeText, timeZone: zone === INDIA_TIME_ZONE ? "Indian time" : zone },
    notes: [],
    split: null,
    parts: [],
  };
  const note = (code: HoroscopeNote["code"], name?: string) => result.notes.push(name ? { code, place: name } : { code });

  if (status !== "EXACT" && status !== "ROUGH" && status !== "UNKNOWN") return result;
  // Indian time would be a guess for somewhere else, so nothing is worked out.
  if (lost) {
    note("foreign-place-not-found", shortName(placeText!, true));
    return result;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return result;

  if (status === "EXACT") {
    if (!time) return result;
    const chart = computeChart({
      date,
      time,
      utcOffsetMinutes: utcOffsetMinutes(zone, date, time),
      latitude: place?.latitude,
      longitude: place?.longitude,
    });
    Object.assign(result, { rashi: chart.rashi, nakshatra: chart.nakshatra, manglik: chart.manglik });
    if (!place) {
      if (placeText) note("place-not-found", shortName(placeText, false));
      else note("manglik-needs-place");
    }
    return result;
  }

  note("manglik-needs-time");
  if (status === "ROUGH" && !band) return result;
  const found = bandChart(date, band ?? "00:00-24:00", utcOffsetMinutes(zone, date));
  result.rashi = found.rashi;
  result.nakshatra = found.nakshatra;
  if (found.parts.length > 1 && !(found.rashi && found.nakshatra)) {
    result.parts = found.parts;
    if (status === "ROUGH") result.split = { at: found.parts[0].end, before: found.parts[0], after: found.parts[1] };
  }
  return result;
}
