/**
 * Birth time answers: the constants and the pure helpers that screens and routes share.
 *
 * This file must stay free of the astronomy code. Client components import it, so it may import
 * only constants. The chart calculation lives on the server.
 */
import { HOROSCOPE_RELIGIONS } from "./constants";

/** The four answers to "Do you know the time of birth?". Empty means not asked yet. */
export const BIRTH_STATUSES = ["EXACT", "ROUGH", "UNKNOWN", "NOT_USED"] as const;
export type BirthStatus = (typeof BIRTH_STATUSES)[number];

export function isBirthStatus(value: unknown): value is BirthStatus {
  return typeof value === "string" && (BIRTH_STATUSES as readonly string[]).includes(value);
}

/** The six parts of the day offered for a rough time. `value` is what is stored. */
export const BIRTH_BANDS = [
  { value: "00:00-04:00", label: "After midnight, 12 to 4 am", name: "After midnight", hours: "12 to 4 am" },
  { value: "04:00-08:00", label: "Early morning, 4 to 8 am", name: "Early morning", hours: "4 to 8 am" },
  { value: "08:00-12:00", label: "Morning, 8 am to 12 noon", name: "Morning", hours: "8 am to 12 noon" },
  { value: "12:00-16:00", label: "Afternoon, 12 to 4 pm", name: "Afternoon", hours: "12 to 4 pm" },
  { value: "16:00-20:00", label: "Evening, 4 to 8 pm", name: "Evening", hours: "4 to 8 pm" },
  { value: "20:00-24:00", label: "Night, 8 pm to 12 midnight", name: "Night", hours: "8 pm to 12 midnight" },
] as const;

/** A rough time may span four hours at most. */
export const ROUGH_BAND_MAX_HOURS = 4;

export const BIRTH_MESSAGES = {
  status: "Select one of the answers.",
  gate: "Select Yes or No.",
  time: "Enter the hour and minute, for example 6 and 45.",
  period: "Select AM or PM.",
  band: "Select the part of the day.",
} as const;

export type Period = "AM" | "PM";

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const two = (n: number) => String(n).padStart(2, "0");

function wholeNumber(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : null;
  const text = (value ?? "").trim();
  return /^\d{1,2}$/.test(text) ? Number(text) : null;
}

/** Whether this is a stored birth time: "HH:MM" on the 24-hour clock. */
export function isValidTime(time: unknown): time is string {
  return typeof time === "string" && TIME.test(time);
}

/**
 * What an hour typed into the "Hour" box means. The box takes 1 to 12. A typed 13 to 23 is read
 * as a 24-hour time, so the hour is converted and PM is selected. 0 is read as 12 AM. For 1 to 12
 * the period is still the member's to choose, so it comes back as null.
 */
export function readHour(typed: string | number): { hour: number; period: Period | null } | null {
  const hour = wholeNumber(typed);
  if (hour === null || hour > 23) return null;
  if (hour === 0) return { hour: 12, period: "AM" };
  if (hour >= 13) return { hour: hour - 12, period: "PM" };
  return { hour, period: null };
}

/**
 * The stored "HH:MM" for the hour, minute and AM / PM boxes, or null while they do not make a
 * time yet (an hour of 1 to 12 needs AM or PM).
 */
export function to24h(hour: string | number, minute: string | number, period: Period | "" | null | undefined): string | null {
  const read = readHour(hour);
  const min = wholeNumber(minute);
  if (!read || min === null || min > 59) return null;
  const half = read.period ?? (period === "AM" || period === "PM" ? period : null);
  if (!half) return null;
  const hours = (read.hour % 12) + (half === "PM" ? 12 : 0);
  return `${two(hours)}:${two(min)}`;
}

/** The three boxes for a stored time. */
export function from24h(time: string | null | undefined): { hour: number; minute: number; period: Period } | null {
  const m = TIME.exec(time ?? "");
  if (!m) return null;
  const hours = Number(m[1]);
  return { hour: hours % 12 === 0 ? 12 : hours % 12, minute: Number(m[2]), period: hours < 12 ? "AM" : "PM" };
}

/** "6:45 am" for a stored time. The end of the day, "24:00", reads "12 midnight". */
export function formatTime(time: string | null | undefined): string {
  if (time === "24:00") return "12 midnight";
  const parts = from24h(time);
  return parts ? `${parts.hour}:${two(parts.minute)} ${parts.period === "AM" ? "am" : "pm"}` : "";
}

/** The line under the time boxes, so the member can check what they typed: "6:45 in the morning". */
export function timeEcho(time: string | null | undefined): string {
  const parts = from24h(time);
  const m = TIME.exec(time ?? "");
  if (!parts || !m) return "";
  const hours = Number(m[1]);
  const part =
    hours < 4 ? "at night, after midnight" : hours < 12 ? "in the morning" : hours < 16 ? "in the afternoon" : hours < 20 ? "in the evening" : "at night";
  return `${parts.hour}:${two(parts.minute)} ${part}`;
}

/** Start and end of a band in minutes from midnight, or null when the text is not a band. */
export function parseBand(band: unknown): { start: number; end: number } | null {
  if (typeof band !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)-(?:([01]\d|2[0-3]):([0-5]\d)|(24):(00))$/.exec(band);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3] ?? m[5]) * 60 + Number(m[4] ?? m[6]);
  return start < end ? { start, end } : null;
}

/**
 * A stored band is "HH:MM-HH:MM" with the start before the end; "24:00" is allowed as the end.
 * Pass `maxHours` to also limit its length (four hours for a rough time).
 */
export function isValidBand(band: unknown, options: { maxHours?: number } = {}): band is string {
  const range = parseBand(band);
  if (!range) return false;
  return options.maxHours === undefined || range.end - range.start <= options.maxHours * 60;
}

/**
 * The named part of the day that contains a band, so a narrowed band ("04:00-05:39") still shows
 * "Early morning, 4 to 8 am" as selected. Null when no single part contains it.
 */
export function parentBand(band: unknown): string | null {
  const range = parseBand(band);
  if (!range) return null;
  for (const part of BIRTH_BANDS) {
    const named = parseBand(part.value)!;
    if (named.start <= range.start && range.end <= named.end) return part.value;
  }
  return null;
}

/** The label of a named part of the day, or "" when the band is not one of the six. */
export function bandLabel(band: unknown): string {
  return BIRTH_BANDS.find((part) => part.value === band)?.label ?? "";
}

/**
 * What a matched viewer reads beside "Birth time" when the horoscope is shared: "6:45 am",
 * "Early morning, 4 to 8 am (approximate)", "Between 4:00 am and 5:39 am (approximate)" or
 * "Not known". A time that is not known reads "Not known" whether or not a part of the day was
 * chosen. "We do not use horoscopes" and "not asked yet" give nothing: they are never shown.
 */
export function birthTimeLabel(status: string | null | undefined, time: string | null | undefined, band: string | null | undefined): string {
  if (status === "NOT_USED") return "";
  if (status === "UNKNOWN") return "Not known";
  if (status === "ROUGH") {
    const named = bandLabel(band);
    if (named) return `${named} (approximate)`;
    const range = parseBand(band);
    if (!range || typeof band !== "string") return "";
    const [from, to] = band.split("-");
    return `Between ${formatTime(from)} and ${formatTime(to)} (approximate)`;
  }
  // EXACT, and rows from before the question existed that hold a time.
  return formatTime(time);
}

/**
 * Families of other religions are first asked "Does your family use horoscopes for marriage?".
 * Hindu, Jain, Sikh and Buddhist families, and profiles with no religion chosen yet, go straight
 * to the four answers.
 */
export function usesHoroscopeGate(religion: string | null | undefined): boolean {
  const value = (religion ?? "").trim();
  return value !== "" && !HOROSCOPE_RELIGIONS.includes(value);
}

/** The birth answers as stored on a profile. */
export interface BirthState {
  dateOfBirth?: string | null;
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
}

/** The birth answers a request sent. A key that is left out was not sent. */
export interface BirthPatch {
  dateOfBirth?: string;
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
  birthPlace?: string | null;
}

/** The columns to write. Only "We do not use horoscopes" fills in the ones after the first three. */
export interface BirthColumns {
  birthTimeStatus?: BirthStatus | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
  birthPlace?: null;
  birthLat?: null;
  birthLng?: null;
  birthTz?: null;
  rashi?: null;
  nakshatra?: null;
  manglik?: null;
  shareHoroscope?: false;
}

export type BirthOutcome =
  | { ok: true; data: BirthColumns }
  | { ok: false; field: "birthTimeStatus" | "birthTime" | "birthTimeBand"; message: string };

const NOT_USED_COLUMNS: BirthColumns = {
  birthTimeStatus: "NOT_USED",
  birthTime: null,
  birthTimeBand: null,
  birthPlace: null,
  birthLat: null,
  birthLng: null,
  birthTz: null,
  rashi: null,
  nakshatra: null,
  manglik: null,
  shareHoroscope: false,
};

/**
 * Applies the birth fields of a request to what is stored and returns the columns to write, or
 * the message for the field that is wrong. Spread the result over the other fields of the save.
 *
 * - "Yes, I know the time" needs a valid time and clears the part of the day.
 * - "Only roughly" needs a part of the day of at most four hours and clears the time. Sending the
 *   named part again keeps a narrowing made inside it; another part replaces it.
 * - "No, I do not know it" clears the time. It keeps a part of the day only when the request
 *   sends one (the caller checks it against the parts calculated for that date).
 * - "We do not use horoscopes" clears the time, the part of the day, the place and every
 *   calculated value, and turns sharing off. The gotra is left alone.
 * - A new date of birth resets a narrowing: a rough time goes back to its named part and a time
 *   that is not known loses its part, because the Moon's changes belong to the old date.
 * - Older callers send only a time: a time means "Yes, I know the time", and clearing the time of
 *   such a profile means "No, I do not know it". Once an answer is stored it never becomes empty.
 */
export function normaliseBirth(current: BirthState, patch: BirthPatch): BirthOutcome {
  const sent = (key: keyof BirthPatch) => patch[key] !== undefined;
  const done = (data: BirthColumns): BirthOutcome => ({ ok: true, data });
  const stored = isBirthStatus(current.birthTimeStatus) ? current.birthTimeStatus : null;
  const storedBand = current.birthTimeBand ?? null;
  const dateChanged = sent("dateOfBirth") && patch.dateOfBirth !== current.dateOfBirth;

  if (!sent("birthTimeStatus") && !sent("birthTime") && !sent("birthTimeBand")) {
    // Nothing about the time was sent, so nothing here can be refused.
    if (stored === "NOT_USED" && sent("birthPlace")) return done({ ...NOT_USED_COLUMNS });
    if (dateChanged && storedBand) {
      if (stored === "UNKNOWN") return done({ birthTimeBand: null });
      const named = stored === "ROUGH" ? parentBand(storedBand) : null;
      if (named && named !== storedBand) return done({ birthTimeBand: named });
    }
    return done({});
  }

  let status: BirthStatus | null = stored;
  if (sent("birthTimeStatus")) {
    if (!isBirthStatus(patch.birthTimeStatus)) return { ok: false, field: "birthTimeStatus", message: BIRTH_MESSAGES.status };
    status = patch.birthTimeStatus;
  } else if (sent("birthTime")) {
    if (patch.birthTime) status = "EXACT";
    else if (stored === "EXACT") status = "UNKNOWN";
  }

  if (status === "NOT_USED") return done({ ...NOT_USED_COLUMNS });

  if (status === "EXACT") {
    const time = sent("birthTime") ? patch.birthTime : current.birthTime;
    if (!isValidTime(time)) return { ok: false, field: "birthTime", message: BIRTH_MESSAGES.time };
    return done({ birthTimeStatus: status, birthTime: time, birthTimeBand: null });
  }

  if (status === "ROUGH") {
    let band = sent("birthTimeBand") ? patch.birthTimeBand : stored === "ROUGH" ? storedBand : null;
    if (!isValidBand(band, { maxHours: ROUGH_BAND_MAX_HOURS })) return { ok: false, field: "birthTimeBand", message: BIRTH_MESSAGES.band };
    // The six buttons show a narrowed band as its named part, so saving the form again sends the
    // named part. That keeps the narrowing; only another part of the day replaces it.
    if (stored === "ROUGH" && storedBand && band !== storedBand && band === parentBand(storedBand)) band = storedBand;
    if (dateChanged) band = parentBand(band) ?? band;
    return done({ birthTimeStatus: status, birthTime: null, birthTimeBand: band });
  }

  if (status === "UNKNOWN") {
    // The part chosen from the birth star question is kept only while the answer itself is
    // untouched. Stating the answer again starts without one, unless the request sends it.
    const untouched = stored === "UNKNOWN" && !sent("birthTimeStatus");
    let band = sent("birthTimeBand") ? patch.birthTimeBand ?? null : untouched ? storedBand : null;
    if (band !== null && !isValidBand(band)) return { ok: false, field: "birthTimeBand", message: BIRTH_MESSAGES.status };
    if (dateChanged) band = null;
    return done({ birthTimeStatus: status, birthTime: null, birthTimeBand: band });
  }

  // Not asked yet. A part of the day means nothing without an answer to the question.
  if (patch.birthTimeBand) return { ok: false, field: "birthTimeStatus", message: BIRTH_MESSAGES.status };
  const cleared: BirthColumns = {};
  if (sent("birthTime")) cleared.birthTime = null;
  if (sent("birthTimeBand")) cleared.birthTimeBand = null;
  return done(cleared);
}

/**
 * The calculated horoscope as the routes send it to a screen. The calculation itself is on the
 * server (birth-chart.ts); only these shapes are shared with client components.
 */
export type HoroscopeNoteCode =
  | "manglik-needs-time"
  | "manglik-needs-place"
  | "place-not-found"
  | "foreign-place-not-found";

/** Why a value is missing. `place` is the name to print in the two "not found" reasons. */
export interface HoroscopeNote {
  code: HoroscopeNoteCode;
  place?: string;
}

/** A stretch of a day, or of a part of the day, in which the Moon kept one sign and one star. */
export interface DayPart {
  /** "HH:MM". Parts meet: one ends at the minute the next starts. The last may end at "24:00". */
  start: string;
  end: string;
  /** What to save as birthTimeBand to choose this part: one minute inside each change. */
  band: string;
  rashi: string;
  nakshatra: string;
}

export interface HoroscopeResult {
  rashi: string | null;
  nakshatra: string | null;
  manglik: string | null;
  /** What the values were worked out from, for the "Worked out for" line. */
  used: {
    status: string | null;
    date: string;
    time: string | null;
    band: string | null;
    place: string | null;
    /** "Indian time", or the time zone of a place outside India. */
    timeZone: string;
  };
  notes: HoroscopeNote[];
  /** Rough time only: the minute the Moon moved on, and the two sides. */
  split: { at: string; before: DayPart; after: DayPart } | null;
  /** The choices to offer while rashi or nakshatra is unsettled. Empty otherwise. */
  parts: DayPart[];
}
