import { CITY_STATE, dietLabel, maritalStatusLabel, sameCity } from "./constants";
import { calcAge, formatHeightShort, formatIncome, MIN_HEIGHT_CM, safeJsonArray } from "./format";
import { checklist, shownCommunity, type TierProfile } from "./profile-tiers";

export { calcAge, formatDate, formatHeight, formatHeightShort, formatIncome, safeJsonArray } from "./format";

export interface MatchCandidate {
  id: string;
  gender: string;
  dateOfBirth: string;
  age?: number;
  /** 0 until the member chooses a height. */
  heightCm: number;
  maritalStatus: string;
  religion: string;
  community: string;
  city: string;
  /** For "same state" half credit. When it is missing the scorer looks the city up. */
  state?: string | null;
  /** City names are compared only for people living in India. Missing means India. */
  country?: string | null;
  education: string;
  diet: string;
  annualIncomeLakhs: number;
}

export interface MatchPreference {
  gender?: string | null;
  minAge: number;
  maxAge: number;
  minHeightCm: number;
  maxHeightCm: number;
  minIncomeLakhs: number;
  religions: string; // JSON string
  communities: string; // JSON string
  cities: string; // JSON string
  maritalStatuses: string; // JSON string
  educations: string; // JSON string
  diets: string; // JSON string
  mustHaveReligion?: boolean;
  mustHaveLocation?: boolean;
}

export interface MatchCriterion {
  key: string;
  label: string;
  value: string;
  met: boolean;
}

export interface MatchResult {
  score: number;
  reasons: string[];
  criteria: MatchCriterion[];
  passedMustHaves: boolean;
}

export interface ScorerOptions {
  /** The state a city is in, for half credit to a city in the same state as a preferred one. */
  stateOf?: (city: string) => string | null | undefined;
}

/** A height range this wide is "any height" and is not counted as a preference. */
export const ANY_HEIGHT = { min: 140, max: 200 } as const;

export function computeMatchScore(
  candidate: MatchCandidate,
  pref: MatchPreference | null | undefined,
  options?: ScorerOptions
): MatchResult {
  return createMatchScorer(pref, options)(candidate);
}

/**
 * Scores a candidate only on the preferences actually stated, so "any" never inflates the result.
 * Near misses on age, height and income, and a city in the same state as a preferred one, earn
 * half credit for ranking but are not shown as met.
 *
 * A criterion is left out altogether, neither met nor missed and never printed, when the
 * profile has no answer for it: no height, an empty marital status, diet, religion, education
 * or city, and a community that is empty or "Prefer not to say".
 */
export function createMatchScorer(
  pref: MatchPreference | null | undefined,
  options: ScorerOptions = {}
): (candidate: MatchCandidate) => MatchResult {
  if (!pref) return () => ({ score: 0, reasons: [], criteria: [], passedMustHaves: true });

  const religions = safeJsonArray(pref.religions);
  const communities = safeJsonArray(pref.communities);
  const cities = safeJsonArray(pref.cities);
  const maritalStatuses = safeJsonArray(pref.maritalStatuses);
  const educations = safeJsonArray(pref.educations);
  const diets = safeJsonArray(pref.diets);
  const heightStated = pref.minHeightCm > ANY_HEIGHT.min || pref.maxHeightCm < ANY_HEIGHT.max;
  const stateOf = (city: string) => (options.stateOf ? options.stateOf(city) : CITY_STATE[city]) || "";
  const preferredStates = new Set(cities.map((city) => stateOf(city).toLowerCase()).filter(Boolean));

  return (c) => {
    if (pref.gender && pref.gender !== "Any" && c.gender !== pref.gender) {
      return { score: 0, reasons: [], criteria: [], passedMustHaves: false };
    }

    const criteria: MatchCriterion[] = [];
    let earned = 0;
    let total = 0;
    const add = (key: string, label: string, value: string, weight: number, met: boolean, near = false) => {
      total += weight;
      earned += met ? weight : near ? weight / 2 : 0;
      criteria.push({ key, label, value, met });
    };

    const age = c.age ?? calcAge(c.dateOfBirth);
    const within = (v: number, min: number, max: number, slack: number) => v >= min - slack && v <= max + slack;

    add("age", "Age", `${age} years`, 20, within(age, pref.minAge, pref.maxAge, 0), within(age, pref.minAge, pref.maxAge, 2));
    if (heightStated && c.heightCm >= MIN_HEIGHT_CM) {
      add(
        "height",
        "Height",
        formatHeightShort(c.heightCm),
        10,
        within(c.heightCm, pref.minHeightCm, pref.maxHeightCm, 0),
        within(c.heightCm, pref.minHeightCm, pref.maxHeightCm, 5)
      );
    }
    if (religions.length && c.religion) add("religion", "Religion", c.religion, 15, religions.includes(c.religion));
    const community = shownCommunity(c.community);
    if (communities.length && community) add("community", "Community", community, 10, communities.includes(community));
    if (cities.length && c.city) {
      const country = (c.country ?? "").trim();
      const inIndia = country === "" || country.toLowerCase() === "india";
      if (inIndia) {
        const met = cities.some((city) => sameCity(city, c.city));
        const state = (c.state || stateOf(c.city)).toLowerCase();
        add("city", "City", c.city, 15, met, !met && state !== "" && preferredStates.has(state));
      } else {
        // A town abroad that shares its name with an Indian city is not that city.
        add("city", "City", `${c.city}, ${country}`, 15, false);
      }
    }
    if (pref.minIncomeLakhs > 0) {
      add(
        "income",
        "Income",
        formatIncome(c.annualIncomeLakhs),
        10,
        c.annualIncomeLakhs >= pref.minIncomeLakhs,
        c.annualIncomeLakhs >= pref.minIncomeLakhs * 0.8
      );
    }
    if (maritalStatuses.length && c.maritalStatus) {
      add("marital", "Marital status", maritalStatusLabel(c.maritalStatus), 8, maritalStatuses.includes(c.maritalStatus));
    }
    if (educations.length && c.education) {
      add("education", "Education", c.education, 6, educations.some((e) => c.education.toLowerCase().includes(e.toLowerCase())));
    }
    if (diets.length && c.diet) add("diet", "Diet", dietLabel(c.diet), 6, diets.includes(c.diet));

    const missed = (key: string) => criteria.some((item) => item.key === key && !item.met);
    const passedMustHaves =
      !(pref.mustHaveReligion && missed("religion")) && !(pref.mustHaveLocation && missed("city"));
    const raw = Math.round((earned / total) * 100);

    return {
      score: passedMustHaves ? raw : Math.min(raw, 42),
      reasons: criteria.filter((item) => item.met).map((item) => item.value).slice(0, 4),
      criteria,
      passedMustHaves,
    };
  };
}

/**
 * The stored completion score: the weighted checklist in profile-tiers.ts. Pass the number of
 * photos when it is known; without it the photo item counts as open.
 */
export function computeCompletionScore(profile: TierProfile, photoCount = 0): number {
  return checklist(profile, { photoCount }).score;
}

/** "Active today" or "Active this week" for members seen recently; nothing for anyone else. */
export function activeLabel(lastActiveAt?: string | Date | null): string | null {
  if (!lastActiveAt) return null;
  const age = Date.now() - new Date(lastActiveAt).getTime();
  if (!(age >= 0)) return null;
  if (age < 86_400_000) return "Active today";
  if (age < 7 * 86_400_000) return "Active this week";
  return null;
}
