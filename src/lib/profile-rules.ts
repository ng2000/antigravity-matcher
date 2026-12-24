import { randomBytes } from "node:crypto";
import { z } from "zod";
import { BIRTH_MESSAGES, BIRTH_STATUSES, isValidBand } from "@/lib/birth";
import { ageProblem } from "@/lib/date-of-birth";

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && date <= new Date();
  }, "Enter a valid date of birth.");

export { ageProblem };

export function newProfileCode(): string {
  return `SUT-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** A change to any of these sends a reviewed profile back for review. */
export const REVIEW_FIELDS = [
  "fullName",
  "gender",
  "dateOfBirth",
  "maritalStatus",
  "religion",
  "community",
  "education",
  "profession",
  "company",
  "annualIncomeLakhs",
  "about",
] as const;

type ReviewValues = Partial<Record<(typeof REVIEW_FIELDS)[number], string | number | null>>;

/**
 * Whether a save changes something the review vouched for. `before` is the stored row and
 * `after` holds only what the request sent; a key that was not sent changes nothing. Spaces
 * around text are ignored, and an empty value equals a missing one.
 */
export function needsReviewAgain(before: ReviewValues, after: ReviewValues): boolean {
  return reviewChanges(before, after).length > 0;
}

/** The reviewed fields this save changes. */
export function reviewChanges(before: ReviewValues, after: ReviewValues): (typeof REVIEW_FIELDS)[number][] {
  const plain = (value: string | number | null | undefined) => (typeof value === "string" ? value.trim() : value ?? "");
  return REVIEW_FIELDS.filter((key) => after[key] !== undefined && plain(after[key]) !== plain(before[key]));
}

const REVIEW_WORDS: Record<(typeof REVIEW_FIELDS)[number], string> = {
  fullName: "name",
  gender: "bride or groom answer",
  dateOfBirth: "date of birth",
  maritalStatus: "marital status",
  religion: "religion",
  community: "community",
  education: "education",
  profession: "profession",
  company: "company",
  annualIncomeLakhs: "income",
  about: "introduction",
};

/** What the save toast says when a reviewed profile goes back into the queue. */
export function reviewNotice(changed: (typeof REVIEW_FIELDS)[number][]): string {
  const words = changed.map((key) => REVIEW_WORDS[key]);
  const what = words.length > 2 ? "the main details changed" : `the ${words.join(" and ")} changed`;
  return `Saved. The profile goes back for review because ${what}.`;
}

export const PHOTO_REVIEW_NOTICE = "Saved. The profile goes back for review because a photo was added.";

/**
 * The profile fields every route validates the same way: the member's, the bureau's and the
 * administrator's. Each is the bare rule, so a route adds `.optional()` where a field may be
 * left out of a request.
 *
 * Family type, family values, brothers and sisters, drinking and smoking accept null, which
 * means "not answered" (see `storedBlanks`). Diet, marital status and height do not: they are
 * required answers.
 */
export const profileFields = {
  heightCm: z.number({ error: "Select a height." }).int("Select a height.").min(120, "Select a height.").max(220, "Select a height."),
  maritalStatus: z.enum(["Never Married", "Divorced", "Widowed", "Awaiting Divorce"], { error: "Select a marital status." }),
  children: z.enum(["NONE", "WITH_ME", "ELSEWHERE"], { error: "Select yes or no for children." }).nullable(),
  diet: z.enum(["Vegetarian", "Eggetarian", "Non-Vegetarian", "Vegan", "Jain"], { error: "Select a diet." }),
  familyType: z.enum(["Nuclear", "Joint"]).nullable(),
  familyValues: z.enum(["Traditional", "Moderate", "Liberal"]).nullable(),
  siblingsCount: z.number().int().min(0).max(20).nullable(),
  drinking: z.enum(["No", "Occasionally", "Yes"]).nullable(),
  smoking: z.enum(["No", "Occasionally", "Yes"]).nullable(),
  /** May be empty: the tier list decides when a community is required. */
  community: z.string().trim().max(100),
  birthTimeStatus: z.enum(BIRTH_STATUSES, { error: BIRTH_MESSAGES.status }),
  birthTime: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, BIRTH_MESSAGES.time).nullable(),
  birthTimeBand: z.string().trim().refine((value) => isValidBand(value), BIRTH_MESSAGES.band).nullable(),
  /** The id of a town on the bundled list. */
  birthPlaceId: z.number().int().positive().nullable(),
  /** Two-letter country code of a birth place outside the list, for example "AE". */
  birthPlaceCountry: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((code) => code.toUpperCase()).nullable(),
  cityId: z.number().int().positive().nullable(),
};

/** How "not answered" is stored for the fields that accept null in a request. */
export const STORED_BLANK = { familyType: "", familyValues: "", drinking: "", smoking: "", siblingsCount: -1 } as const;

type Blankable = keyof typeof STORED_BLANK;

/** The same fields with every null among the five above replaced by its stored blank. */
export function storedBlanks<T extends Partial<Record<Blankable, string | number | null>>>(
  fields: T
): { [K in keyof T]: K extends Blankable ? Exclude<T[K], null> | (typeof STORED_BLANK)[K] : T[K] } {
  const out: Record<string, unknown> = { ...fields };
  for (const key of Object.keys(STORED_BLANK) as Blankable[]) {
    if (out[key] === null) out[key] = STORED_BLANK[key];
  }
  return out as { [K in keyof T]: K extends Blankable ? Exclude<T[K], null> | (typeof STORED_BLANK)[K] : T[K] };
}

/** A member's privacy choices, each with its stricter value and what the member chose. */
const PRIVACY_CHOICES = [
  ["hideContactInfo", true, "hiding contact details"],
  ["blurPhotos", true, "blurred photos"],
  ["shareHoroscope", false, "keeping the horoscope private"],
  ["visibleToBureaus", false, "staying hidden from bureaus"],
] as const;

type PrivacyChoices = Partial<Record<(typeof PRIVACY_CHOICES)[number][0], boolean | null>>;

/**
 * An administrator may tighten a member's privacy choices but never loosen them. Returns the
 * message for the first choice a save would loosen, or null. Bureau clients have no login, so
 * their choices are the bureau's to make.
 */
export function refuseLoosening(stored: PrivacyChoices & { userId?: string | null }, patch: PrivacyChoices): string | null {
  if (!stored.userId) return null;
  const found = PRIVACY_CHOICES.find(
    ([key, strict]) => patch[key] !== undefined && patch[key] !== strict && Boolean(stored[key]) === strict
  );
  return found ? `This member chose ${found[2]}. Only the member can change that.` : null;
}
