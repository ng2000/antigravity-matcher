export interface MatchCandidate {
  id: string;
  gender: string;
  dateOfBirth: string;
  age?: number;
  heightCm: number;
  maritalStatus: string;
  religion: string;
  community: string;
  city: string;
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

export function safeJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function calcAge(dateOfBirth: string): number {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return 28;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

export function formatHeight(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}" (${cm} cm)`;
}

export function formatIncome(lakhs: number): string {
  if (lakhs <= 0) return "Not disclosed";
  return `₹${lakhs} LPA`;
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

export function computeMatchScore(
  candidate: MatchCandidate,
  pref: MatchPreference | null | undefined
): MatchResult {
  return createMatchScorer(pref)(candidate);
}

/**
 * Scores a candidate only on the preferences actually stated, so "any" never inflates the result.
 * Near misses on age, height and income earn half credit for ranking but are not shown as met.
 */
export function createMatchScorer(
  pref: MatchPreference | null | undefined
): (candidate: MatchCandidate) => MatchResult {
  if (!pref) return () => ({ score: 0, reasons: [], criteria: [], passedMustHaves: true });

  const religions = safeJsonArray(pref.religions);
  const communities = safeJsonArray(pref.communities);
  const cities = safeJsonArray(pref.cities);
  const maritalStatuses = safeJsonArray(pref.maritalStatuses);
  const educations = safeJsonArray(pref.educations);
  const diets = safeJsonArray(pref.diets);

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
    add(
      "height",
      "Height",
      formatHeight(c.heightCm).split(" (")[0],
      10,
      within(c.heightCm, pref.minHeightCm, pref.maxHeightCm, 0),
      within(c.heightCm, pref.minHeightCm, pref.maxHeightCm, 5)
    );
    if (religions.length) add("religion", "Religion", c.religion, 15, religions.includes(c.religion));
    if (communities.length) add("community", "Community", c.community, 10, communities.includes(c.community));
    if (cities.length) add("city", "City", c.city, 15, cities.includes(c.city));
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
    if (maritalStatuses.length) add("marital", "Marital status", c.maritalStatus, 8, maritalStatuses.includes(c.maritalStatus));
    if (educations.length) {
      add("education", "Education", c.education, 6, educations.some((e) => c.education.toLowerCase().includes(e.toLowerCase())));
    }
    if (diets.length) add("diet", "Diet", c.diet, 6, diets.includes(c.diet));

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

export function computeCompletionScore(p: Partial<{
  fullName: string;
  dateOfBirth: string;
  religion: string;
  community: string;
  motherTongue: string;
  city: string;
  education: string;
  college: string | null;
  profession: string;
  company: string | null;
  fatherOccupation: string | null;
  motherOccupation: string | null;
  about: string;
  hobbies: string;
  contactPhone: string | null;
}>): number {
  let filled = 0;
  const checks = [
    Boolean(p.fullName),
    Boolean(p.dateOfBirth),
    Boolean(p.religion),
    Boolean(p.community),
    Boolean(p.motherTongue),
    Boolean(p.city),
    Boolean(p.education),
    Boolean(p.college),
    Boolean(p.profession),
    Boolean(p.company),
    Boolean(p.fatherOccupation),
    Boolean(p.motherOccupation),
    Boolean(p.about && p.about.length >= 25),
    safeJsonArray(p.hobbies).length > 0,
    Boolean(p.contactPhone),
  ];
  for (const c of checks) if (c) filled++;
  return Math.round((filled / checks.length) * 100);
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
