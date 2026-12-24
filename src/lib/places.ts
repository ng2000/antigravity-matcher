/**
 * Towns and birth places. Server only: it carries the bundled list of Indian towns
 * (data/places-in.json, from GeoNames, CC BY 4.0), so no client component may import it.
 */
import { CITY_STATE, INDIA_STATES } from "./constants";
import data from "./data/places-in.json";

/** Where a birth place is on the map, for horoscope calculations. */
export interface Place {
  latitude: number;
  longitude: number;
  timeZone: string;
}

/** A town on the list, or one of the app's own two area names. */
export interface ListedPlace extends Place {
  /** GeoNames id. */
  id: number;
  name: string;
  state: string;
}

export const INDIA_TIME_ZONE = "Asia/Kolkata";
const LOOKUP_TIMEOUT_MS = 1500;

type Row = [id: number, name: string, state: number, latitude: number, longitude: number, population: number, oldNames: string[]];

interface Town {
  place: ListedPlace;
  population: number;
  key: string;
  oldNames: string[];
  oldKeys: string[];
}

const clean = (text: string) => text.trim().replace(/\s+/g, " ");
const keyOf = (text: string) => clean(text).toLowerCase();
const segments = (text: string) => text.split(",").map(clean).filter(Boolean);

/** Old names people still type. Shown as the reason a town matched ahead of other spellings. */
const OLD_NAMES = new Set(
  ["Bombay", "Calcutta", "Madras", "Bangalore", "Baroda", "Poona", "Banaras", "Allahabad", "Gurgaon", "Trivandrum",
    "Cochin", "Mysore", "Mangalore", "Pondicherry", "Simla", "Vizag", "Calicut", "Trichy", "Belgaum", "Hubli"].map(keyOf)
);

let cache: { towns: Town[]; byId: Map<number, Town>; byKey: Map<string, Town[]> } | null = null;

/** The list, read once. It is sorted by population, largest first. */
function list() {
  if (cache) return cache;
  const towns = (data.places as unknown as Row[]).map(([id, name, state, latitude, longitude, population, oldNames]): Town => ({
    place: { id, name, state: data.states[state], latitude, longitude, timeZone: INDIA_TIME_ZONE },
    population: Math.max(1, population),
    key: keyOf(name),
    oldNames,
    oldKeys: oldNames.map(keyOf),
  }));
  const byKey = new Map<string, Town[]>();
  for (const town of towns) {
    for (const key of new Set([town.key, ...town.oldKeys])) {
      const same = byKey.get(key);
      if (same) same.push(town);
      else byKey.set(key, [town]);
    }
  }
  cache = { towns, byId: new Map(towns.map((town) => [town.place.id, town])), byKey };
  return cache;
}

export function placeById(id: number): ListedPlace | null {
  return list().byId.get(id)?.place ?? null;
}

export interface PlaceMatch {
  id: number;
  name: string;
  state: string;
  label: string;
  /** The old name that matched, when the current name did not. */
  matched: string | null;
}

/** Towns for a search box, the likeliest first. */
export function searchPlaces(q: string, limit = 8): PlaceMatch[] {
  const text = keyOf(q);
  if (!text) return [];
  const found: { score: number; match: PlaceMatch }[] = [];
  for (const town of list().towns) {
    let weight = 0;
    let matched: string | null = null;
    if (town.key === text) weight = 100;
    else if (town.key.startsWith(text)) weight = 20;
    else {
      const old = town.oldKeys
        .map((key, i) => ({ key, name: town.oldNames[i] }))
        .filter((o) => o.key.startsWith(text))
        .sort((a, b) =>
          Number(b.key === text) - Number(a.key === text) || Number(OLD_NAMES.has(b.key)) - Number(OLD_NAMES.has(a.key)));
      if (old.length) {
        weight = old[0].key === text ? 20 : 1;
        matched = old[0].name;
      } else if (town.key.split(" ").slice(1).some((_, i, words) => words.slice(i).join(" ").startsWith(text))) {
        weight = 0.5;
      }
    }
    if (!weight) continue;
    const { id, name, state } = town.place;
    found.push({ score: town.population * weight, match: { id, name, state, label: `${name}, ${state}`, matched } });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, limit).map((f) => f.match);
}

/** The app's own two area names. They are not towns on the list, and are never renamed. */
const OWN_NAMES: Record<string, { name: string; state: string; at: string }> = {
  "delhi ncr": { name: "Delhi NCR", state: "Delhi", at: "Delhi" },
  goa: { name: "Goa", state: "Goa", at: "Panjim" },
};

const stateNamed = (text: string | null | undefined) => INDIA_STATES.find((s) => keyOf(s) === keyOf(text ?? "")) ?? null;

/** The current or old name, weighted so a town's own name beats another's old one. */
function bestNamed(key: string, state: string | null): ListedPlace | null {
  let towns = list().byKey.get(key) ?? [];
  if (state) {
    const inState = towns.filter((town) => town.place.state === state);
    if (inState.length) towns = inState;
  }
  const score = (town: Town) => town.population * (town.key === key ? 100 : 20);
  return towns.reduce<Town | null>((best, town) => (!best || score(town) > score(best) ? town : best), null)?.place ?? null;
}

/**
 * The one listed town that typed text means, or null. Only the part before the first comma is the
 * name; a state after it, or passed in, is preferred.
 */
export function findPlace(text: string, state?: string | null): ListedPlace | null {
  const [name, ...rest] = segments(text);
  if (!name) return null;
  const key = keyOf(name);
  const own = OWN_NAMES[key];
  if (own) return { ...bestNamed(keyOf(own.at), own.state)!, name: own.name, state: own.state };
  const wanted = stateNamed(state) ?? rest.map(stateNamed).find(Boolean) ?? null;
  return bestNamed(key, wanted);
}

export function canonicalCity(text: string, state?: string | null): { city: string; state: string } | null {
  const found = findPlace(text, state);
  return found ? { city: found.name, state: found.state } : null;
}

export function stateOfCity(name: string): string | null {
  return findPlace(name)?.state ?? CITY_STATE[clean(name)] ?? null;
}

function titleCase(text: string): string {
  const value = clean(text);
  const oneCase = value === value.toLowerCase() || value === value.toUpperCase();
  return (oneCase ? value.toLowerCase() : value).replace(/(^|[\s\-(.])(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());
}

/**
 * The city and state to store, for the member, bureau and administrator routes alike. A chosen
 * town (cityId) wins. Typed text takes the listed spelling when the town is found. A state the
 * request sent is never overwritten, and a city outside India is kept as typed.
 */
export function resolveCity(input: {
  cityId?: number | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}): { city?: string; state?: string } {
  const city = input.city ? clean(input.city) : undefined;
  const state = input.state ? clean(input.state) : undefined;
  const asSent = { ...(city !== undefined ? { city } : {}), ...(state !== undefined ? { state } : {}) };
  if (input.country && keyOf(input.country) !== "india") return asSent;
  const chosen = input.cityId ? placeById(input.cityId) : null;
  if (chosen) return { city: chosen.name, state: state ?? chosen.state };
  if (!city) return asSent;
  const found = findPlace(city, state);
  if (found && (!state || OWN_NAMES[keyOf(found.name)] || keyOf(found.state) === keyOf(state))) {
    return { city: found.name, state: state ?? found.state };
  }
  return { city: titleCase(city), ...(state !== undefined ? { state } : {}) };
}

export type LocationChanges =
  | { ok: true; data: { city?: string; state?: string; country?: string } }
  | { ok: false; field: "city" | "state" };

/**
 * The where-they-live part of a profile save: the columns to write, through resolveCity(). A
 * state is required only in India, so a typed town the list lacks must come with one.
 */
export function locationChanges(
  current: { city: string; state: string; country: string },
  sent: { cityId?: number | null; city?: string; state?: string; country?: string }
): LocationChanges {
  if (sent.city === undefined && !sent.cityId && sent.state === undefined && sent.country === undefined) return { ok: true, data: {} };
  const chosen = sent.cityId ? placeById(sent.cityId) : null;
  if (sent.cityId && !chosen && !sent.city) return { ok: false, field: "city" };
  // A town chosen from the Indian list is in India, whatever was stored before.
  const country = sent.country ?? (chosen ? "India" : current.country);
  const inIndia = !country || keyOf(country) === "india";
  const resolved = resolveCity({ ...sent, country });
  const data: { city?: string; state?: string; country?: string } = { ...resolved };
  if (sent.country !== undefined || chosen) data.country = country;
  const newCity = resolved.city !== undefined && keyOf(resolved.city) !== keyOf(current.city);
  // The old state belongs to the old town or country.
  if (resolved.state === undefined && (newCity || keyOf(country) !== keyOf(current.country))) data.state = "";
  if (inIndia && (data.city ?? current.city) && !(data.state ?? current.state)) return { ok: false, field: "state" };
  return { ok: true, data };
}

// ───────────────────────────── Outside the list ─────────────────────────────

export interface LookupRow {
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country_code?: string;
  country?: string;
  admin1?: string;
}
export type Lookup = (name: string) => Promise<LookupRow[]>;

/** Open-Meteo's free geocoding service. It is sent the place name and nothing else. */
const openMeteo: Lookup = async (name) => {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
  if (!res.ok) return [];
  return ((await res.json()) as { results?: LookupRow[] }).results ?? [];
};

/** A failed or slow lookup is the same as finding nothing. */
async function ask(lookup: Lookup, name: string): Promise<LookupRow[]> {
  try {
    return await lookup(name);
  } catch {
    return [];
  }
}

export interface WorldMatch {
  name: string;
  state: string;
  country: string;
  countryCode: string;
  label: string;
}

/** Places outside India for a search box. */
export async function searchWorld(q: string, lookup: Lookup = openMeteo): Promise<WorldMatch[]> {
  const rows = await ask(lookup, clean(q));
  return rows
    .filter((r) => r.country_code && r.country_code !== "IN" && r.country)
    .slice(0, 5)
    .map((r) => ({
      name: r.name,
      state: r.admin1 ?? "",
      country: r.country!,
      countryCode: r.country_code!,
      label: [r.name, r.admin1 === r.name ? "" : r.admin1, r.country].filter(Boolean).join(", "),
    }));
}

/**
 * Coordinates and time zone for typed text. With no country code, or IN, the list comes first. Any
 * other code never touches the Indian list and keeps only places in that country.
 */
export async function locatePlace(text: string, countryCode?: string | null, lookup: Lookup = openMeteo): Promise<Place | null> {
  const [name, region] = segments(text);
  if (!name) return null;
  const code = countryCode?.toUpperCase() || null;
  if (!code || code === "IN") {
    const listed = findPlace(text);
    if (listed) return listed;
  }
  const rows = (await ask(lookup, name)).filter((r) => r.timezone && typeof r.latitude === "number" && typeof r.longitude === "number");
  let hit: LookupRow | undefined;
  if (code) {
    const inCountry = rows.filter((r) => r.country_code === code);
    hit = inCountry.find((r) => region && keyOf(r.admin1 ?? "") === keyOf(region)) ?? inCountry[0];
  } else {
    hit = rows.find((r) => r.country_code === "IN") ?? rows[0];
  }
  return hit ? { latitude: hit.latitude, longitude: hit.longitude, timeZone: hit.timezone! } : null;
}

let countries: Map<string, string> | null = null;

/** The country code when the text ends in a country's name: "Salem, Oregon, United States" is US. */
export function countryInText(text: string): string | null {
  const parts = segments(text);
  if (parts.length < 2) return null;
  if (!countries) {
    countries = new Map([["usa", "US"], ["uk", "GB"], ["uae", "AE"]]);
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of letters) {
      for (const b of letters) {
        const name = names.of(a + b);
        if (name && name !== a + b) countries.set(keyOf(name), a + b);
      }
    }
  }
  return countries.get(keyOf(parts[parts.length - 1])) ?? null;
}

export interface BirthPlaceInput {
  placeId?: number | null;
  text?: string | null;
  countryCode?: string | null;
  /** What is stored now, so an unchanged place keeps its coordinates. */
  stored?: { birthPlace: string | null; birthLat: number | null; birthLng: number | null; birthTz: string | null } | null;
}

export interface ResolvedBirthPlace {
  place: Place | null;
  source: "list" | "stored" | "lookup" | null;
  outsideIndia: boolean;
}

/**
 * The birth place, in this order: the town chosen from the list, the stored coordinates when the
 * text has not changed, then the list, and only for a town the list lacks the outside lookup
 * (never with `network: false`).
 */
export async function resolveBirthPlace(
  input: BirthPlaceInput,
  { network = true, lookup = openMeteo }: { network?: boolean; lookup?: Lookup } = {}
): Promise<ResolvedBirthPlace> {
  const text = clean(input.text ?? "");
  const code = input.countryCode?.toUpperCase() || (text ? countryInText(text) : null);
  const outsideIndia = Boolean(code && code !== "IN");
  const done = (place: Place | null, source: ResolvedBirthPlace["source"]) => ({
    place: place && { latitude: place.latitude, longitude: place.longitude, timeZone: place.timeZone },
    source: place ? source : null,
    outsideIndia,
  });

  const chosen = !outsideIndia && input.placeId ? placeById(input.placeId) : null;
  if (chosen) return done(chosen, "list");
  if (!text) return done(null, null);
  const stored = input.stored;
  if (stored && clean(stored.birthPlace ?? "") === text && stored.birthLat !== null && stored.birthLng !== null && stored.birthTz) {
    return done({ latitude: stored.birthLat, longitude: stored.birthLng, timeZone: stored.birthTz }, "stored");
  }
  if (!outsideIndia) {
    const listed = findPlace(text);
    if (listed) return done(listed, "list");
  }
  if (!network) return done(null, null);
  return done(await locatePlace(text, code, lookup), "lookup");
}

/** Minutes ahead of UTC that clocks in `timeZone` showed on that local date and time. */
export function utcOffsetMinutes(timeZone: string, date: string, time = "12:00"): number {
  const read = (instant: Date) => {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(instant)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const m = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?/);
    return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
  };
  try {
    // Start from the wall-clock time read as UTC, then correct once with that moment's offset.
    const naive = new Date(`${date}T${time}:00Z`);
    const first = read(naive);
    return read(new Date(naive.getTime() - first * 60_000));
  } catch {
    return 330;
  }
}
