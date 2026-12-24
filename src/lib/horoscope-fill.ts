import { isBirthStatus, normaliseBirth, parentBand, BIRTH_MESSAGES, type BirthPatch, type HoroscopeResult } from "./birth";
import { chartFor, dayParts } from "./birth-chart";
import { gunaMilan, type GunaMilan } from "./horoscope";
import { INDIA_TIME_ZONE, placeById, resolveBirthPlace, utcOffsetMinutes, type Lookup, type ResolvedBirthPlace } from "./places";
import { prisma } from "./prisma";

/** The stored birth columns the calculation reads. */
export interface StoredBirth {
  dateOfBirth: string;
  birthTimeStatus: string | null;
  birthTime: string | null;
  birthTimeBand: string | null;
  birthPlace: string | null;
  birthLat: number | null;
  birthLng: number | null;
  birthTz: string | null;
  rashi: string | null;
  nakshatra: string | null;
  manglik: string | null;
}

const BIRTH_SELECT = {
  dateOfBirth: true,
  birthTimeStatus: true,
  birthTime: true,
  birthTimeBand: true,
  birthPlace: true,
  birthLat: true,
  birthLng: true,
  birthTz: true,
  rashi: true,
  nakshatra: true,
  manglik: true,
} as const;

export interface BirthInput {
  dateOfBirth: string;
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
  birthPlace?: string | null;
  birthPlaceId?: number | null;
  birthPlaceCountry?: string | null;
}

/** An older caller sends only a time: a time means it is known, and a place alone that it is not. */
function statusOf(birth: BirthInput): string | null {
  if (isBirthStatus(birth.birthTimeStatus)) return birth.birthTimeStatus;
  return birth.birthTime ? "EXACT" : birth.birthPlace ? "UNKNOWN" : null;
}

function calculate(birth: BirthInput, resolved: ResolvedBirthPlace): HoroscopeResult {
  const result = chartFor(
    {
      dateOfBirth: birth.dateOfBirth,
      status: statusOf(birth),
      time: birth.birthTime,
      band: birth.birthTimeBand,
      placeText: birth.birthPlace,
      outsideIndia: resolved.outsideIndia,
    },
    resolved.place
  );
  result.used.status = birth.birthTimeStatus ?? null;
  return result;
}

const columnsOf = (result: HoroscopeResult, resolved: ResolvedBirthPlace) => ({
  rashi: result.rashi,
  nakshatra: result.nakshatra,
  manglik: result.manglik,
  birthLat: resolved.place?.latitude ?? null,
  birthLng: resolved.place?.longitude ?? null,
  birthTz: resolved.place?.timeZone ?? null,
});

/** The calculated columns and the result for one set of birth details. Nothing is read or written. */
export async function calculateHoroscope(birth: BirthInput, options: { network?: boolean; lookup?: Lookup } = {}) {
  const resolved: ResolvedBirthPlace = birth.birthTimeStatus === "NOT_USED"
    ? { place: null, source: null, outsideIndia: false }
    : await resolveBirthPlace({ placeId: birth.birthPlaceId, text: birth.birthPlace, countryCode: birth.birthPlaceCountry }, options);
  const result = calculate(birth, resolved);
  return { data: columnsOf(result, resolved), result };
}

/**
 * What a screen shows for a stored profile, without any outside lookup. When the stored values
 * cannot be worked out again that way, they are carried as they are: redoing them on Indian time
 * could replace a right value with a wrong one.
 */
export async function horoscopeView(stored: StoredBirth): Promise<HoroscopeResult> {
  const resolved = await resolveBirthPlace({ text: stored.birthPlace, stored }, { network: false });
  const result = calculate(stored, resolved);
  const status = stored.birthTimeStatus;
  if (status === "NOT_USED") return result;
  const notAsked = !status && !stored.birthTime;
  if (!notAsked && !(stored.birthPlace && !resolved.place)) return result;
  // A rough or unknown time was saved by this release, on Indian time. The same answer now keeps
  // the follow-up question available.
  const sameOnIndianTime = (status === "ROUGH" || status === "UNKNOWN") && !resolved.outsideIndia &&
    result.rashi === stored.rashi && result.nakshatra === stored.nakshatra;
  if (sameOnIndianTime) return result;
  return {
    ...result,
    rashi: stored.rashi,
    nakshatra: stored.nakshatra,
    manglik: stored.manglik,
    notes: stored.manglik ? [] : result.notes,
    split: null,
    parts: [],
  };
}

export type BirthChanges = BirthPatch & {
  birthPlaceId?: number | null;
  birthPlaceCountry?: string | null;
  shareHoroscope?: boolean;
};

export type HoroscopeChanges =
  | { ok: true; data: Record<string, string | number | boolean | null>; result: HoroscopeResult }
  | { ok: false; field: "birthTimeStatus" | "birthTime" | "birthTimeBand" | "birthPlace" | "shareHoroscope"; message: string };

export const SHARE_MESSAGE = "Add birth details before sharing a horoscope.";
export const PLACE_MESSAGE = "Choose the place of birth from the list, or tap I do not know the place.";

/**
 * The birth part of a profile save. `data` holds the columns to write over the rest of the request
 * (rashi, nakshatra and manglik are never taken from a request), `result` what the screen shows.
 * Pass null as the id for a profile that does not exist yet.
 */
export async function horoscopeChanges(profileId: string | null, fields: BirthChanges): Promise<HoroscopeChanges> {
  const current: StoredBirth | null = profileId
    ? await prisma.candidateProfile.findUnique({ where: { id: profileId }, select: BIRTH_SELECT })
    : null;
  const dateOfBirth = fields.dateOfBirth ?? current?.dateOfBirth ?? "";
  const outcome = normaliseBirth(current ?? { dateOfBirth }, fields);
  if (!outcome.ok) return outcome;
  // Checked after the birth fields of this request: there must be something to share.
  const answer = outcome.data.birthTimeStatus ?? current?.birthTimeStatus;
  if (fields.shareHoroscope === true && (!answer || answer === "NOT_USED")) {
    return { ok: false, field: "shareHoroscope", message: SHARE_MESSAGE };
  }
  if (fields.birthPlaceId && !placeById(fields.birthPlaceId)) return { ok: false, field: "birthPlace", message: PLACE_MESSAGE };

  const data: Record<string, string | number | boolean | null> = { ...outcome.data };
  if (fields.birthPlace === "") data.birthPlace = null;
  const blank: StoredBirth = {
    dateOfBirth, birthTimeStatus: null, birthTime: null, birthTimeBand: null, birthPlace: null,
    birthLat: null, birthLng: null, birthTz: null, rashi: null, nakshatra: null, manglik: null,
  };
  const before = current ?? blank;
  const next: StoredBirth = {
    ...before,
    ...(fields.birthPlace !== undefined ? { birthPlace: fields.birthPlace || null } : {}),
    ...outcome.data,
    dateOfBirth,
  };
  const changed =
    !current || Boolean(fields.birthPlaceId || fields.birthPlaceCountry) ||
    (["dateOfBirth", "birthTimeStatus", "birthTime", "birthTimeBand", "birthPlace"] as const).some((key) => next[key] !== current[key]);
  if (!changed) return { ok: true, data, result: await horoscopeView(next) };

  if (next.birthTimeStatus === "NOT_USED") {
    return { ok: true, data, result: calculate(next, { place: null, source: null, outsideIndia: false }) };
  }

  const resolved = await resolveBirthPlace({
    placeId: fields.birthPlaceId,
    text: next.birthPlace,
    countryCode: fields.birthPlaceCountry,
    stored: current,
  });
  const zone = resolved.place?.timeZone ?? INDIA_TIME_ZONE;
  // The day's parts are in local time, so a narrowing does not survive a move to another zone.
  if (current && (current.birthTz ?? INDIA_TIME_ZONE) !== zone && next.birthTimeBand && next.birthTimeBand === current.birthTimeBand) {
    next.birthTimeBand = next.birthTimeStatus === "ROUGH" ? parentBand(next.birthTimeBand) : null;
    data.birthTimeBand = next.birthTimeBand;
  }
  // For an unknown time the only bands are the ones calculated here.
  if (next.birthTimeStatus === "UNKNOWN" && fields.birthTimeBand && next.birthTimeBand) {
    const lost = resolved.outsideIndia && !resolved.place;
    const parts = lost ? [] : dayParts(dateOfBirth, utcOffsetMinutes(zone, dateOfBirth));
    if (!parts.some((part) => part.band === next.birthTimeBand)) return { ok: false, field: "birthTimeBand", message: BIRTH_MESSAGES.band };
  }

  const result = calculate(next, resolved);
  return { ok: true, data: { ...data, ...columnsOf(result, resolved) }, result };
}

type Sharer = {
  gender: string;
  rashi: string | null;
  nakshatra: string | null;
  shareHoroscope: boolean;
  birthTimeStatus: string | null;
};

/**
 * Guna milan between two members, only when both have chosen to share their horoscope. A profile
 * that has not answered the birth question counts as not sharing: its values may have been typed.
 */
export function gunaBetween(a: Sharer, b: Sharer): GunaMilan | null {
  if (!a.shareHoroscope || !b.shareHoroscope || a.gender === b.gender) return null;
  if (!a.birthTimeStatus || !b.birthTimeStatus) return null;
  if (!a.rashi || !a.nakshatra || !b.rashi || !b.nakshatra) return null;
  const [groom, bride] = a.gender === "Male" ? [a, b] : [b, a];
  return gunaMilan({ rashi: groom.rashi!, nakshatra: groom.nakshatra! }, { rashi: bride.rashi!, nakshatra: bride.nakshatra! });
}
