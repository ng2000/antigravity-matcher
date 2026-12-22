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

interface MatchPreferenceLists {
  religions: string[];
  communities: string[];
  cities: string[];
  maritalStatuses: string[];
  educations: string[];
  diets: string[];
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

export function computeMatchScore(
  candidate: MatchCandidate,
  pref: MatchPreference | null | undefined
): { score: number; reasons: string[]; passedMustHaves: boolean } {
  return createMatchScorer(pref)(candidate);
}

export function createMatchScorer(
  pref: MatchPreference | null | undefined
): (candidate: MatchCandidate) => { score: number; reasons: string[]; passedMustHaves: boolean } {
  const lists: MatchPreferenceLists | null = pref
    ? {
        religions: safeJsonArray(pref.religions),
        communities: safeJsonArray(pref.communities),
        cities: safeJsonArray(pref.cities),
        maritalStatuses: safeJsonArray(pref.maritalStatuses),
        educations: safeJsonArray(pref.educations),
        diets: safeJsonArray(pref.diets),
      }
    : null;

  return (candidate) => computeMatchScoreWithLists(candidate, pref, lists);
}

function computeMatchScoreWithLists(
  candidate: MatchCandidate,
  pref: MatchPreference | null | undefined,
  lists: MatchPreferenceLists | null
): { score: number; reasons: string[]; passedMustHaves: boolean } {
  if (!pref || !lists) {
    return { score: 75, reasons: ["General compatibility"], passedMustHaves: true };
  }

  const { religions, communities, cities, maritalStatuses, educations, diets } = lists;

  const age = candidate.age ?? calcAge(candidate.dateOfBirth);
  const reasons: string[] = [];
  let earned = 0;
  let total = 0;
  let passedMustHaves = true;

  // Gender check (hard filter when specified and not "Any")
  if (pref.gender && pref.gender !== "Any" && candidate.gender !== pref.gender) {
    return { score: 0, reasons: ["Gender preference mismatch"], passedMustHaves: false };
  }

  // Age (weight 20)
  total += 20;
  if (age >= pref.minAge && age <= pref.maxAge) {
    earned += 20;
    reasons.push(`Age ${age} in preferred range`);
  } else if (Math.abs(age - pref.minAge) <= 2 || Math.abs(age - pref.maxAge) <= 2) {
    earned += 10;
  }

  // Height (weight 10)
  total += 10;
  if (candidate.heightCm >= pref.minHeightCm && candidate.heightCm <= pref.maxHeightCm) {
    earned += 10;
  } else if (
    Math.abs(candidate.heightCm - pref.minHeightCm) <= 5 ||
    Math.abs(candidate.heightCm - pref.maxHeightCm) <= 5
  ) {
    earned += 5;
  }

  // Religion (weight 15)
  total += 15;
  if (religions.length === 0 || religions.includes(candidate.religion)) {
    earned += 15;
    if (religions.length > 0) reasons.push(`${candidate.religion}`);
  } else if (pref.mustHaveReligion) {
    passedMustHaves = false;
  }

  // Community (weight 10)
  total += 10;
  if (communities.length === 0 || communities.includes(candidate.community)) {
    earned += 10;
    if (communities.length > 0) reasons.push(`${candidate.community}`);
  }

  // City / Location (weight 15)
  total += 15;
  if (cities.length === 0 || cities.includes(candidate.city)) {
    earned += 15;
    if (cities.length > 0) reasons.push(`Based in ${candidate.city}`);
  } else if (pref.mustHaveLocation) {
    passedMustHaves = false;
  }

  // Income (weight 10)
  total += 10;
  if (pref.minIncomeLakhs <= 0 || candidate.annualIncomeLakhs >= pref.minIncomeLakhs) {
    earned += 10;
    if (pref.minIncomeLakhs > 0) reasons.push(`Meets income criteria`);
  } else if (candidate.annualIncomeLakhs >= pref.minIncomeLakhs * 0.8) {
    earned += 5;
  }

  // Marital status (weight 8)
  total += 8;
  if (maritalStatuses.length === 0 || maritalStatuses.includes(candidate.maritalStatus)) {
    earned += 8;
  }

  // Education (weight 6)
  total += 6;
  if (
    educations.length === 0 ||
    educations.some((e) => candidate.education.toLowerCase().includes(e.toLowerCase()))
  ) {
    earned += 6;
    if (educations.length > 0) reasons.push(candidate.education);
  }

  // Diet (weight 6)
  total += 6;
  if (diets.length === 0 || diets.includes(candidate.diet)) {
    earned += 6;
    if (diets.length > 0) reasons.push(`${candidate.diet} lifestyle`);
  }

  const rawScore = total > 0 ? Math.round((earned / total) * 100) : 75;
  const finalScore = passedMustHaves ? rawScore : Math.min(rawScore, 42);

  return {
    score: finalScore,
    reasons: reasons.slice(0, 4),
    passedMustHaves,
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
