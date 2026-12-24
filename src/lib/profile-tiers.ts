/**
 * The one tier list: what a new profile starts with, which answers are needed before a profile
 * can be shown, what counts as "not answered", the checklist and its score, and the rows a
 * profile shows. Member screens, the server gate, the bureau and admin forms all read it here.
 *
 * Pure: it imports only other pure files, never node or the database, so client components
 * can use it too.
 */
import { BIRTH_MESSAGES, birthTimeLabel, isBirthStatus, isValidBand, isValidTime, ROUGH_BAND_MAX_HOURS } from "./birth";
import {
  CHILDREN_VALUES,
  COMMUNITIES_BY_RELIGION,
  communityLabel,
  dietLabel,
  MANGLIK_OPTIONS,
  maritalStatusLabel,
  NEVER_MARRIED,
  PREFER_NOT_TO_SAY,
} from "./constants";
import { formatDate, formatHeight, formatIncome, MIN_HEIGHT_CM, safeJsonArray } from "./format";
import { firstName, voice, type Voice, type VoiceMode } from "./voice";

/** Whatever is known about a profile. Every key is optional, so a row, a draft or an API reply all fit. */
export interface TierProfile {
  userId?: string | null;
  managedByBureauId?: string | null;
  managedByLabel?: string | null;
  fullName?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  heightCm?: number | null;
  maritalStatus?: string | null;
  children?: string | null;
  religion?: string | null;
  community?: string | null;
  motherTongue?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  education?: string | null;
  college?: string | null;
  profession?: string | null;
  company?: string | null;
  annualIncomeLakhs?: number | null;
  familyType?: string | null;
  familyValues?: string | null;
  fatherOccupation?: string | null;
  motherOccupation?: string | null;
  siblingsCount?: number | null;
  diet?: string | null;
  drinking?: string | null;
  smoking?: string | null;
  about?: string | null;
  hobbies?: string | null;
  contactPhone?: string | null;
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
  birthPlace?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
  manglik?: string | null;
  gotra?: string | null;
  shareHoroscope?: boolean | null;
  onboardedAt?: Date | string | null;
  detailsConfirmedAt?: Date | string | null;
}

const text = (value: string | null | undefined) => (value ?? "").trim();

// ───────────────────────────── A new profile ─────────────────────────────

/**
 * What every create path writes for a new profile before anything is asked. No value here states
 * a fact about the person: height 0, brothers and sisters -1 and empty text all mean "not
 * answered". Hidden from bureaus and photos blurred until the member chooses otherwise. The
 * caller adds the name, bride or groom, date of birth, who the profile is for, the profile code,
 * the avatar colour and the contact email. The country keeps its column default and is set with
 * the city.
 */
export function newProfileFacts() {
  return {
    heightCm: 0,
    maritalStatus: "",
    children: null as string | null,
    religion: "",
    community: "",
    motherTongue: "",
    city: "",
    state: "",
    education: "",
    profession: "",
    annualIncomeLakhs: 0,
    familyType: "",
    familyValues: "",
    siblingsCount: -1,
    diet: "",
    drinking: "",
    smoking: "",
    birthTimeStatus: null as string | null,
    shareHoroscope: false,
    about: "",
    hobbies: "[]",
    visibleToBureaus: false,
    blurPhotos: true,
    hideContactInfo: true,
    verificationStatus: "PENDING",
    profileStatus: "ACTIVE",
    completionScore: 0,
  };
}

// ───────────────────────────── Answered or not ─────────────────────────────

/** One rule per value that can be "not answered". */
export const ANSWERED = {
  heightCm: (p: TierProfile) => (p.heightCm ?? 0) >= MIN_HEIGHT_CM,
  maritalStatus: (p: TierProfile) => text(p.maritalStatus) !== "",
  children: (p: TierProfile) => CHILDREN_VALUES.includes(p.children ?? ""),
  religion: (p: TierProfile) => text(p.religion) !== "",
  /** "Prefer not to say" is an answer. */
  community: (p: TierProfile) => text(p.community) !== "",
  motherTongue: (p: TierProfile) => text(p.motherTongue) !== "",
  city: (p: TierProfile) => text(p.city) !== "",
  education: (p: TierProfile) => text(p.education) !== "",
  profession: (p: TierProfile) => text(p.profession) !== "",
  annualIncomeLakhs: (p: TierProfile) => (p.annualIncomeLakhs ?? 0) > 0,
  familyType: (p: TierProfile) => text(p.familyType) !== "",
  familyValues: (p: TierProfile) => text(p.familyValues) !== "",
  siblingsCount: (p: TierProfile) => (p.siblingsCount ?? -1) >= 0,
  diet: (p: TierProfile) => text(p.diet) !== "",
  drinking: (p: TierProfile) => text(p.drinking) !== "",
  smoking: (p: TierProfile) => text(p.smoking) !== "",
  /** Any of the four answers, "We do not use horoscopes" included. */
  birthTimeStatus: (p: TierProfile) => isBirthStatus(p.birthTimeStatus),
};
export type AnswerKey = keyof typeof ANSWERED;

export function answered(profile: TierProfile, key: AnswerKey): boolean {
  return ANSWERED[key](profile);
}

/** The community as others read it: nothing for an empty answer or for "Prefer not to say". */
export function shownCommunity(community: string | null | undefined): string {
  const value = text(community);
  return value === PREFER_NOT_TO_SAY ? "" : value;
}

export type CommunityRule = "required" | "optional" | "hidden";

/**
 * Whether the community question applies. Required for the five religions that have a list,
 * an optional text box for the others, and not asked for "No religion" or before a religion
 * is chosen.
 */
export function communityRule(religion: string | null | undefined): CommunityRule {
  const value = text(religion);
  if (!value || value === "No religion") return "hidden";
  return COMMUNITIES_BY_RELIGION[value] ? "required" : "optional";
}

// ───────────────────────────── Needed before a profile is shown ─────────────────────────────

/** The six screens after the account exists, steps 4 to 9. */
export const FIRST_RUN_STEPS = ["background", "birth", "basics", "work", "photo", "check"] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

/** "Step n of 9": background is 4, check is 9. */
export const stepNumber = (step: FirstRunStep) => FIRST_RUN_STEPS.indexOf(step) + 4;
/** The number of steps from this one to the last, both included. */
export const stepsLeft = (step: FirstRunStep) => FIRST_RUN_STEPS.length - FIRST_RUN_STEPS.indexOf(step);

export type RequirementKey =
  | "religion"
  | "community"
  | "motherTongue"
  | "birthTimeStatus"
  | "birthTime"
  | "birthTimeBand"
  | "maritalStatus"
  | "children"
  | "heightCm"
  | "diet"
  | "city"
  | "education"
  | "profession";

export interface LiveRequirement {
  /** The profile field, as forms and the API name it. */
  key: RequirementKey;
  /** The step that asks it. */
  step: FirstRunStep;
  /** Fits "Add your … to finish." */
  label: (profile: TierProfile) => string;
  /** Shown under the field when the answer is missing. */
  message: (profile: TierProfile) => string;
  met: (profile: TierProfile) => boolean;
}

const previouslyMarried = (p: TierProfile) => ANSWERED.maritalStatus(p) && text(p.maritalStatus) !== NEVER_MARRIED;

/**
 * Every answer a profile row needs before it can be shown, in the order the steps ask them.
 * The yes or no on bureau visibility and a relative's own name are not on the row: the request
 * that makes the profile visible checks those.
 */
export const LIVE_REQUIREMENTS: readonly LiveRequirement[] = [
  { key: "religion", step: "background", label: () => "religion", message: () => "Select a religion.", met: ANSWERED.religion },
  {
    key: "community",
    step: "background",
    label: (p) => communityLabel(p.religion).toLowerCase(),
    message: (p) => `Select a ${communityLabel(p.religion).toLowerCase()}, or tap Prefer not to say.`,
    met: (p) => communityRule(p.religion) !== "required" || ANSWERED.community(p),
  },
  { key: "motherTongue", step: "background", label: () => "mother tongue", message: () => "Select a mother tongue.", met: ANSWERED.motherTongue },
  { key: "birthTimeStatus", step: "birth", label: () => "birth details", message: () => BIRTH_MESSAGES.status, met: ANSWERED.birthTimeStatus },
  {
    key: "birthTime",
    step: "birth",
    label: () => "birth time",
    message: () => BIRTH_MESSAGES.time,
    met: (p) => p.birthTimeStatus !== "EXACT" || isValidTime(p.birthTime),
  },
  {
    key: "birthTimeBand",
    step: "birth",
    label: () => "rough birth time",
    message: () => BIRTH_MESSAGES.band,
    met: (p) => p.birthTimeStatus !== "ROUGH" || isValidBand(p.birthTimeBand, { maxHours: ROUGH_BAND_MAX_HOURS }),
  },
  { key: "maritalStatus", step: "basics", label: () => "marital status", message: () => "Select a marital status.", met: ANSWERED.maritalStatus },
  {
    key: "children",
    step: "basics",
    label: () => "answer about children",
    message: () => "Select yes or no for children.",
    met: (p) => !previouslyMarried(p) || ANSWERED.children(p),
  },
  { key: "heightCm", step: "basics", label: () => "height", message: () => "Select a height.", met: ANSWERED.heightCm },
  { key: "diet", step: "basics", label: () => "diet", message: () => "Select a diet.", met: ANSWERED.diet },
  { key: "city", step: "work", label: () => "city", message: () => "Choose the city from the list, or tap My town is not listed.", met: ANSWERED.city },
  { key: "education", step: "work", label: () => "education", message: () => "Select the highest education.", met: ANSWERED.education },
  {
    key: "profession",
    step: "work",
    label: () => "work",
    message: () => "Enter the work, for example Teacher, or choose Student or Not working.",
    met: ANSWERED.profession,
  },
];

export interface MissingAnswer {
  key: RequirementKey;
  label: string;
  step: FirstRunStep;
  message: string;
}

/** The required answers this profile still lacks, in step order. Empty when it can be shown. */
export function missingForLive(profile: TierProfile): MissingAnswer[] {
  return LIVE_REQUIREMENTS.filter((item) => !item.met(profile)).map((item) => ({
    key: item.key,
    label: item.label(profile),
    step: item.step,
    message: item.message(profile),
  }));
}

/**
 * The first required answer a save would take away, or null. It compares, so a profile from
 * before this release that already lacks an answer can still save its other changes. Only for a
 * profile that has been shown.
 */
export function lostRequirement(before: TierProfile, after: TierProfile): RequirementKey | null {
  const already = new Set(missingForLive(before).map((item) => item.key));
  return missingForLive(after).find((item) => !already.has(item.key))?.key ?? null;
}

/**
 * What the server changes by itself on a save, whatever the screen sent: a never married person
 * has no answer about children, a new religion starts without the old community, and a religion
 * that has no community question keeps none.
 */
export function savedCleanUps(
  current: TierProfile | null,
  sent: Pick<TierProfile, "religion" | "community" | "maritalStatus" | "children">
): { community?: string; children?: null } {
  const out: { community?: string; children?: null } = {};
  if (sent.religion !== undefined || sent.community !== undefined) {
    const religion = sent.religion ?? current?.religion;
    const changed = Boolean(current) && sent.religion !== undefined && sent.religion !== current!.religion;
    if ((changed && sent.community === undefined) || (communityRule(religion) === "hidden" && text(sent.community ?? current?.community))) {
      out.community = "";
    }
  }
  if ((sent.maritalStatus ?? current?.maritalStatus) === NEVER_MARRIED && (sent.children ?? current?.children) != null) {
    out.children = null;
  }
  return out;
}

/** The fields each step must have answered, for the screens that ask them. */
export function requiredKeys(step: FirstRunStep): RequirementKey[] {
  return LIVE_REQUIREMENTS.filter((item) => item.step === step).map((item) => item.key);
}

/**
 * Where an unfinished member carries on: the first step with a required answer missing, then the
 * photo step while there is no photo, otherwise the last step.
 */
export function firstRunStep(profile: TierProfile, photoCount: number): FirstRunStep {
  return missingForLive(profile)[0]?.step ?? (photoCount > 0 ? "check" : "photo");
}

// ───────────────────────────── Defaults nobody chose ─────────────────────────────

/** What the app wrote by itself before this release. A value equal to one of these may never have been chosen. */
const OLD_DEFAULTS = {
  familyType: "Nuclear",
  familyValues: "Moderate",
  siblingsCount: 1,
  diet: "Vegetarian",
  drinking: "No",
  smoking: "No",
  maritalStatus: "Never Married",
} as const;

export type OldDefaultKey = keyof typeof OLD_DEFAULTS | "heightCm";

/** Old default heights: 170 and 160 from sign-up, 175 and 163 from accounts an administrator made, 168 from the column. */
const OLD_HEIGHTS: Record<string, readonly number[]> = { Male: [170, 175, 168], Female: [160, 163, 168] };
const SIGNUP_HEIGHT: Record<string, number> = { Male: 170, Female: 160 };

/** Whether this value still equals the default the app used to write for it. */
export function isOldDefault(profile: TierProfile, key: OldDefaultKey): boolean {
  if (key === "heightCm") return (OLD_HEIGHTS[profile.gender ?? ""] ?? [168]).includes(profile.heightCm ?? -1);
  return profile[key] === OLD_DEFAULTS[key];
}

const TAPPED_THROUGH = ["familyType", "familyValues", "siblingsCount", "diet", "drinking", "smoking"] as const;
const FAMILY_AND_LIFESTYLE = ["familyType", "familyValues", "siblingsCount", "drinking", "smoking"] as const;

export type UnconfirmedKey = (typeof TAPPED_THROUGH)[number] | "heightCm" | "maritalStatus";

/** What these rules need to know about who the row belongs to. Select all three, always. */
type Ownership = Required<Pick<TierProfile, "userId" | "onboardedAt" | "detailsConfirmedAt">>;

/**
 * The rows others must not see yet on a member's profile from before this release.
 *
 * Nothing stored is changed. A visible member profile that has not been confirmed is treated as
 * "tapped straight through" only when all six of family type, family values, brothers and
 * sisters, diet, drinking and smoking still hold the old defaults; those six are then hidden. If
 * the height is also the old sign-up default for a bride or groom and the marital status is
 * "Never Married", those two are hidden as well. Every other profile is shown as stored, and so
 * are bureau clients and confirmed profiles.
 */
export function unconfirmedDefaults(profile: TierProfile & Ownership): UnconfirmedKey[] {
  if (!profile.userId || !profile.onboardedAt || profile.detailsConfirmedAt) return [];
  if (!TAPPED_THROUGH.every((key) => profile[key] === OLD_DEFAULTS[key])) return [];
  const keys: UnconfirmedKey[] = [...TAPPED_THROUGH];
  if (profile.maritalStatus === OLD_DEFAULTS.maritalStatus && profile.heightCm === SIGNUP_HEIGHT[profile.gender ?? ""]) {
    keys.push("heightCm", "maritalStatus");
  }
  return keys;
}

const BLANKS: Record<UnconfirmedKey, string | number> = {
  familyType: "",
  familyValues: "",
  siblingsCount: -1,
  diet: "",
  drinking: "",
  smoking: "",
  heightCm: 0,
  maritalStatus: "",
};

/** The same row with its unconfirmed defaults set to "not answered", for other people and for scoring. */
export function withoutUnconfirmedDefaults<T extends TierProfile & Ownership>(profile: T): T {
  const keys = unconfirmedDefaults(profile);
  if (keys.length === 0) return profile;
  return { ...profile, ...Object.fromEntries(keys.map((key) => [key, BLANKS[key]])) };
}

/** The family and lifestyle rows that still hold an old default: Nuclear, Moderate, 1, No, No. */
export function oldDefaultKeys(profile: TierProfile): (typeof FAMILY_AND_LIFESTYLE)[number][] {
  return FAMILY_AND_LIFESTYLE.filter((key) => isOldDefault(profile, key));
}

/**
 * Whether others may see this profile's horoscope and count it for guna milan and the Manglik
 * filter: sharing is on and the birth question has an answer other than "We do not use
 * horoscopes". A member who has not been asked yet does not share, whatever the switch says.
 */
export function sharesHoroscope(profile: TierProfile): boolean {
  return Boolean(profile.shareHoroscope) && isBirthStatus(profile.birthTimeStatus) && profile.birthTimeStatus !== "NOT_USED";
}

/**
 * What a profile that shares its horoscope asks of a viewer who sees no guna milan (spec 8.2).
 * "share": the viewer has rashi and nakshatra and keeps them private. "star": the time is not
 * known, or a rough time was left unsettled. "add": anyone else. Null: say nothing, because the
 * viewer does not use horoscopes, or because nothing they do would bring a score.
 */
export function gunaPrompt(viewer: TierProfile, other: TierProfile): "share" | "star" | "add" | null {
  if (!other.rashi || !other.nakshatra) return null;
  const status = viewer.birthTimeStatus;
  if (status === "NOT_USED") return null;
  if (isBirthStatus(status) && viewer.rashi && viewer.nakshatra) return viewer.shareHoroscope ? null : "share";
  if (status === "UNKNOWN" || status === "ROUGH") return "star";
  return "add";
}

// ───────────────────────────── The checklist and its score ─────────────────────────────

/** The about text counts as done from this many characters. It is never required. */
export const ABOUT_DONE_LENGTH = 40;

export type ChecklistKey = "core" | "photo" | "birth" | "about" | "phone" | "family" | "lifestyle" | "work" | "interests";

export interface ChecklistItem {
  key: ChecklistKey;
  label: string;
  weight: number;
  done: boolean;
  /** Why it is worth doing. Empty for the core details. */
  benefit: string;
  /** What the row opens: the photo picker or an edit section. Empty for the core details. */
  opens: "" | "photos" | "birth" | "about" | "contact" | "family" | "lifestyle" | "work";
}

type ChecklistRule = Omit<ChecklistItem, "done"> & { done: (profile: TierProfile, photoCount: number) => boolean };

/** One weighted list in place of "profile strength". The weights add up to 100. */
const CHECKLIST: readonly ChecklistRule[] = [
  {
    key: "core",
    label: "Core details",
    weight: 45,
    benefit: "",
    opens: "",
    // Done once the profile has been shown, or for a bureau's client. Hiding the profile later does not undo it.
    done: (p) => Boolean(p.onboardedAt) || p.userId === null,
  },
  { key: "photo", label: "Photo", weight: 15, benefit: "Families reply more to profiles with a face photo.", opens: "photos", done: (_p, photos) => photos > 0 },
  { key: "birth", label: "Birth details", weight: 10, benefit: "See guna milan with people who share theirs.", opens: "birth", done: ANSWERED.birthTimeStatus },
  { key: "about", label: "About", weight: 8, benefit: "A few lines help families decide.", opens: "about", done: (p) => text(p.about).length >= ABOUT_DONE_LENGTH },
  {
    key: "phone",
    label: "Phone",
    weight: 6,
    benefit: "So a match can call you, and so we can confirm it is you if you forget your password.",
    opens: "contact",
    done: (p) => text(p.contactPhone) !== "",
  },
  {
    key: "family",
    label: "Family",
    weight: 6,
    benefit: "Families look for this first.",
    opens: "family",
    done: (p) => ANSWERED.familyType(p) && ANSWERED.siblingsCount(p) && (text(p.fatherOccupation) !== "" || text(p.motherOccupation) !== ""),
  },
  { key: "lifestyle", label: "Lifestyle", weight: 4, benefit: "Helps families know your habits.", opens: "lifestyle", done: (p) => ANSWERED.drinking(p) && ANSWERED.smoking(p) },
  {
    key: "work",
    label: "College, company or income",
    weight: 3,
    benefit: "Adds detail to your work.",
    opens: "work",
    done: (p) => text(p.college) !== "" || text(p.company) !== "" || ANSWERED.annualIncomeLakhs(p),
  },
  { key: "interests", label: "Interests", weight: 3, benefit: "Gives people something to ask about.", opens: "about", done: (p) => safeJsonArray(p.hobbies).length > 0 },
];

export type ChecklistLevel = "Essentials done" | "Nearly complete" | "Complete";

export interface Checklist {
  /** 0 to 100. A member who has just made the profile visible, with no photo or phone, has 55. */
  score: number;
  level: ChecklistLevel;
  items: ChecklistItem[];
}

export function checklist(profile: TierProfile, options: { photoCount?: number } = {}): Checklist {
  const photoCount = options.photoCount ?? 0;
  const items = CHECKLIST.map(({ done, ...item }) => ({ ...item, done: done(profile, photoCount) }));
  const score = items.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0);
  return { score, level: score >= 95 ? "Complete" : score >= 70 ? "Nearly complete" : "Essentials done", items };
}

// ───────────────────────────── "Start with a draft" ─────────────────────────────

const cap = (value: string) => (value ? value[0].toUpperCase() + value.slice(1) : value);

/** "Civil Engineer" reads "civil engineer" inside a sentence. Short forms such as "UX" or "B.Tech" are left alone. */
function inSentence(phrase: string): string {
  return phrase
    .split(/\s+/)
    .map((word) => {
      const at = word.search(/[A-Za-z]/);
      if (at < 0) return word;
      const rest = word.slice(at + 1);
      if (/[A-Z0-9./&]/.test(rest)) return word;
      return word.slice(0, at) + word[at].toLowerCase() + rest;
    })
    .join(" ");
}

function article(phrase: string): "a" | "an" {
  const first = phrase.replace(/^[^A-Za-z0-9]+/, "").split(/[\s-]/)[0] ?? "";
  // Short forms are read letter by letter: "an HR manager", "an MBA", but "a UX designer".
  if (/^[A-Z0-9]+$/.test(first)) return /^[AEFHILMNORSX8]/.test(first) ? "an" : "a";
  if (/^(uni|use|usu|uti|eu|one)/i.test(first)) return "a";
  if (/^(hon|hour|heir)/i.test(first)) return "an";
  return /^[aeiou]/i.test(first) ? "an" : "a";
}

/**
 * A first draft of the about text, built only from answers that exist. Nothing is invented and
 * the member edits it before it is saved. Pass the voice (or "staff") the screen is using.
 */
export function aboutDraft(profile: TierProfile, speaker?: Voice | VoiceMode): string {
  const v = typeof speaker === "object" ? speaker : voice(profile, speaker);
  const self = v.kind === "self";
  // A draft is read by other families, so it names the person even on a bureau's screen.
  const name = self ? "" : firstName(profile.fullName);
  const gender = profile.gender === "Female" || profile.gender === "Male" ? profile.gender : "";
  const they = self ? "I" : gender === "Female" ? "She" : gender === "Male" ? "He" : "They";
  const their = self ? "My" : gender === "Female" ? "Her" : gender === "Male" ? "His" : "Their";
  let named = false;
  /** The name the first time, then "She". A name or "she" takes "works"; "I" and "they" take "work". */
  const subject = (): [string, boolean] => {
    if (self || !name || named) return [they, !self && they !== "They"];
    named = true;
    return [name, true];
  };
  const possessive = () => {
    if (self || !name || named) return their;
    named = true;
    return `${name}'s`;
  };
  const sentences: string[] = [];
  /** Ends the sentence, unless it already ends with the full stop of a short form such as "B.E.". */
  const say = (sentence: string) => sentences.push(sentence.endsWith(".") ? sentence : `${sentence}.`);

  const work = text(profile.profession);
  const city = text(profile.city);
  const kind = /^not working$/i.test(work) ? "none" : /^(student|homemaker)$/i.test(work) ? "be" : work ? "work" : "none";
  if (kind !== "none" || city) {
    const [who, one] = subject();
    const parts: string[] = [];
    if (kind === "work") parts.push(`${one ? "works" : "work"} as ${article(inSentence(work))} ${inSentence(work)}`);
    if (kind === "be") parts.push(`${self ? "am" : one ? "is" : "are"} a ${work.toLowerCase()}`);
    if (city) parts.push(`${one ? "lives" : "live"} in ${city}`);
    say(`${who} ${parts.join(" and ")}`);
  }

  const education = text(profile.education);
  const college = text(profile.college);
  const studied =
    !education || education === "Other"
      ? ""
      : /^Class \d+$/.test(education)
        ? ` up to ${education}`
        : education === "Diploma"
          ? " for a diploma"
          : education === "Ph.D"
            ? " for a Ph.D"
            : ` ${education}`;
  if (studied || college) say(`${subject()[0]} studied${studied}${college ? ` at ${college}` : ""}`);

  const tongue = text(profile.motherTongue);
  if (tongue && tongue !== "Other") say(`${possessive()} mother tongue is ${tongue}`);

  if (ANSWERED.familyType(profile)) {
    const [who, one] = subject();
    say(`${who} ${one ? "comes" : "come"} from a ${text(profile.familyType).toLowerCase()} family`);
  }

  if (ANSWERED.siblingsCount(profile)) {
    const [who, one] = subject();
    const count = profile.siblingsCount as number;
    const have = one ? "has" : "have";
    say(count === 0 ? `${who} ${have} no brothers or sisters` : count === 1 ? `${who} ${have} 1 brother or sister` : `${who} ${have} ${count} brothers and sisters`);
  }

  return sentences.join(" ");
}

// ───────────────────────────── The rows a profile shows ─────────────────────────────

export type FactGroupKey = "basics" | "religion" | "work" | "family" | "lifestyle" | "horoscope";

export interface FactRow {
  key: string;
  label: string;
  value: string;
}

export interface FactGroup {
  key: FactGroupKey;
  title: string;
  rows: FactRow[];
}

export interface FactOptions {
  /**
   * The member's own page. A fact that has not been answered reads "Not added" there. For
   * everyone else it is left out, and so is "Prefer not to say".
   */
  own?: boolean;
}

export const NOT_ADDED = "Not added";

const GROUP_TITLES: Record<FactGroupKey, string> = {
  basics: "Basics",
  religion: "Religion and community",
  work: "Home, education and work",
  family: "Family",
  lifestyle: "Lifestyle",
  horoscope: "Horoscope",
};

/**
 * The label and value pairs a profile shows, in groups. A group with nothing to show is left
 * out, so no screen has to render an empty heading, a "0'0"" height or a "-1".
 */
export function factRows(profile: TierProfile, options: FactOptions = {}): FactGroup[] {
  const own = Boolean(options.own);
  const groups: Record<FactGroupKey, FactRow[]> = { basics: [], religion: [], work: [], family: [], lifestyle: [], horoscope: [] };
  /** `blankable` rows are the facts that start as "not answered"; the rest are simply optional. */
  const add = (group: FactGroupKey, key: string, label: string, value: string | null | undefined, blankable = false) => {
    const shown = text(value);
    if (shown) groups[group].push({ key, label, value: shown });
    else if (blankable && own) groups[group].push({ key, label, value: NOT_ADDED });
  };

  add("basics", "dateOfBirth", "Date of birth", formatDate(profile.dateOfBirth));
  add("basics", "maritalStatus", "Marital status", maritalStatusLabel(text(profile.maritalStatus)), true);
  if (previouslyMarried(profile)) add("basics", "children", "Children", childrenText(profile, own), true);
  add("basics", "heightCm", "Height", formatHeight(profile.heightCm), true);

  add("religion", "religion", "Religion", profile.religion);
  add("religion", "community", communityLabel(profile.religion), own ? profile.community : shownCommunity(profile.community));
  add("religion", "motherTongue", "Mother tongue", profile.motherTongue);

  add("work", "livesIn", "Lives in", livesIn(profile));
  add("work", "education", "Education", profile.education);
  add("work", "college", "College", profile.college);
  add("work", "profession", "Work", profile.profession);
  add("work", "company", "Company", profile.company);
  add("work", "annualIncomeLakhs", "Yearly income", ANSWERED.annualIncomeLakhs(profile) ? formatIncome(profile.annualIncomeLakhs as number) : "", true);

  add("family", "familyType", "Family type", profile.familyType, true);
  add("family", "familyValues", "Family values", profile.familyValues, true);
  add("family", "fatherOccupation", "Father", profile.fatherOccupation);
  add("family", "motherOccupation", "Mother", profile.motherOccupation);
  add("family", "siblingsCount", "Brothers and sisters", ANSWERED.siblingsCount(profile) ? (profile.siblingsCount === 0 ? "None" : String(profile.siblingsCount)) : "", true);

  add("lifestyle", "diet", "Diet", dietLabel(text(profile.diet)), true);
  add("lifestyle", "drinking", "Drinking", profile.drinking, true);
  add("lifestyle", "smoking", "Smoking", profile.smoking, true);

  add("horoscope", "rashi", "Rashi", profile.rashi);
  add("horoscope", "nakshatra", "Nakshatra", profile.nakshatra);
  // Calculated only. A value typed under an earlier version that is not one of the three is not shown.
  add("horoscope", "manglik", "Manglik", MANGLIK_OPTIONS.includes(profile.manglik ?? "") ? profile.manglik : "");
  add("horoscope", "gotra", "Gotra", profile.gotra);
  add("horoscope", "birthTime", "Birth time", birthTimeLabel(profile.birthTimeStatus, profile.birthTime, profile.birthTimeBand));
  add("horoscope", "birthPlace", "Birth place", profile.birthPlace);

  return (Object.keys(groups) as FactGroupKey[])
    .filter((key) => groups[key].length > 0)
    .map((key) => ({ key, title: GROUP_TITLES[key], rows: groups[key] }));
}

/** The rows with these keys, in the order asked for, from any group. */
export function pickFacts(groups: FactGroup[], keys: readonly string[]): FactRow[] {
  const all = groups.flatMap((group) => group.rows);
  return keys.flatMap((key) => all.filter((row) => row.key === key));
}

function childrenText(profile: TierProfile, own: boolean): string {
  if (profile.children === "NONE") return "None";
  if (profile.children === "ELSEWHERE") return "Yes, living elsewhere";
  if (profile.children !== "WITH_ME") return "";
  // The member's own page speaks as the form did; everyone else reads about her or him.
  if (own) return voice(profile).childrenWith;
  return `Yes, living with ${profile.gender === "Female" ? "her" : profile.gender === "Male" ? "him" : "them"}`;
}

/** "Pune, Maharashtra". A state named like its city is said once, and the country only outside India. */
function livesIn(profile: TierProfile): string {
  const city = text(profile.city);
  const state = text(profile.state);
  const country = text(profile.country);
  return [city, state.toLowerCase() === city.toLowerCase() ? "" : state, country.toLowerCase() === "india" ? "" : country].filter(Boolean).join(", ");
}
