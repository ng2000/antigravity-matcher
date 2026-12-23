import { computeChart, gunaMilan, type GunaMilan } from "./horoscope";
import { locatePlace, utcOffsetMinutes } from "./places";
import { prisma } from "./prisma";

type BirthDetails = { dateOfBirth?: string; birthTime?: string | null; birthPlace?: string | null };
type Stars = { rashi?: string | null; nakshatra?: string | null; manglik?: string | null };

/** Rashi, nakshatra and manglik for a birth date, time and place. Anything that can't be worked out is null. */
export async function calculateHoroscope(birth: { dateOfBirth: string; birthTime?: string | null; birthPlace?: string | null }): Promise<Required<Stars>> {
  const none = { rashi: null, nakshatra: null, manglik: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth.dateOfBirth) || (!birth.birthTime && !birth.birthPlace)) return none;
  try {
    const place = birth.birthPlace ? await locatePlace(birth.birthPlace) : null;
    // Without a findable place the clock is taken as Indian time, which is enough for the Moon.
    const offset = utcOffsetMinutes(place?.timeZone ?? "Asia/Kolkata", birth.dateOfBirth, birth.birthTime || "12:00");
    const chart = computeChart({
      date: birth.dateOfBirth,
      time: birth.birthTime || null,
      utcOffsetMinutes: offset,
      latitude: place?.latitude,
      longitude: place?.longitude,
    });
    return { rashi: chart.rashi, nakshatra: chart.nakshatra, manglik: chart.manglik };
  } catch {
    return none;
  }
}

/**
 * The horoscope part of a profile save. Rashi, nakshatra and manglik are never taken from the
 * request: they are recalculated whenever the birth date, time or place changes, and left alone otherwise.
 */
export async function horoscopeChanges(profileId: string | null, fields: BirthDetails & Stars): Promise<Stars> {
  const touched = fields.dateOfBirth !== undefined || fields.birthTime !== undefined || fields.birthPlace !== undefined;
  if (!touched) return { rashi: undefined, nakshatra: undefined, manglik: undefined };
  const current = profileId
    ? await prisma.candidateProfile.findUnique({ where: { id: profileId }, select: { dateOfBirth: true, birthTime: true, birthPlace: true } })
    : null;
  const dateOfBirth = fields.dateOfBirth ?? current?.dateOfBirth;
  if (!dateOfBirth) return { rashi: undefined, nakshatra: undefined, manglik: undefined };
  return calculateHoroscope({
    dateOfBirth,
    birthTime: fields.birthTime !== undefined ? fields.birthTime : current?.birthTime,
    birthPlace: fields.birthPlace !== undefined ? fields.birthPlace : current?.birthPlace,
  });
}

type Sharer = { gender: string; rashi: string | null; nakshatra: string | null; shareHoroscope: boolean };

/** Guna milan between two members, only when both have chosen to share their horoscope. */
export function gunaBetween(a: Sharer, b: Sharer): GunaMilan | null {
  if (!a.shareHoroscope || !b.shareHoroscope || a.gender === b.gender) return null;
  if (!a.rashi || !a.nakshatra || !b.rashi || !b.nakshatra) return null;
  const [groom, bride] = a.gender === "Male" ? [a, b] : [b, a];
  return gunaMilan({ rashi: groom.rashi!, nakshatra: groom.nakshatra! }, { rashi: bride.rashi!, nakshatra: bride.nakshatra! });
}
