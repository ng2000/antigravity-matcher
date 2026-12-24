/** The answers of the three sign-up screens and the rules they are checked with. Pure. */
import { ageProblem, readDate, type DateParts } from "@/lib/date-of-birth";

export type SignUpStep = "who" | "name" | "signin";
export const SIGN_UP_STEPS: readonly SignUpStep[] = ["who", "name", "signin"];

/** The seven buttons of screen 1. A blank gender is asked as "Bride or groom?". */
export const WHO_CHOICES = [
  { value: "self", label: "Myself", managedByLabel: "Self", gender: "" },
  { value: "son", label: "My son", managedByLabel: "Parent", gender: "Male" },
  { value: "daughter", label: "My daughter", managedByLabel: "Parent", gender: "Female" },
  { value: "brother", label: "My brother", managedByLabel: "Sibling", gender: "Male" },
  { value: "sister", label: "My sister", managedByLabel: "Sibling", gender: "Female" },
  { value: "relative", label: "A relative", managedByLabel: "Relative", gender: "" },
  { value: "friend", label: "A friend", managedByLabel: "Friend", gender: "" },
];

/** Everything typed, apart from the password, which is never stored. */
export interface SignUpAnswers {
  who: string;
  /** The answer to "Bride or groom?", for the choices that do not say. */
  gender: string;
  fullName: string;
  date: DateParts;
  accountName: string;
  email: string;
  terms: boolean;
}

export const EMPTY_ANSWERS: SignUpAnswers = { who: "", gender: "", fullName: "", date: { day: "", month: "", year: "" }, accountName: "", email: "", terms: false };

export type SignUpErrors = Partial<Record<"who" | "gender" | "fullName" | "dateOfBirth" | "accountName" | "email" | "password" | "terms", string>>;

const choiceOf = (a: SignUpAnswers) => WHO_CHOICES.find((c) => c.value === a.who);
export const asksGender = (a: SignUpAnswers) => choiceOf(a)?.gender === "";

/** What the answers mean for the profile. */
export function profileOf(a: SignUpAnswers) {
  const choice = choiceOf(a);
  return { managedByLabel: choice?.managedByLabel ?? "Self", gender: choice ? choice.gender || a.gender : "", fullName: a.fullName.trim() };
}

const named = (value: string) => value.trim().length >= 2 && value.trim().length <= 100;

export function signUpErrors(step: SignUpStep, a: SignUpAnswers, password = ""): SignUpErrors {
  const errors: SignUpErrors = {};
  const { managedByLabel, gender } = profileOf(a);
  if (step === "who") {
    if (!choiceOf(a)) errors.who = "Select who this profile is for.";
    else if (!gender) errors.gender = "Select bride or groom.";
  } else if (step === "name") {
    if (!named(a.fullName)) errors.fullName = "Enter the full name.";
    const date = readDate(a.date);
    const problem = date.error || ageProblem(date.iso, gender);
    if (problem) errors.dateOfBirth = problem;
  } else {
    if (managedByLabel !== "Self" && !named(a.accountName)) errors.accountName = "Enter your own name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email.trim())) errors.email = "Enter an email address like name@example.com.";
    if (password.length < 8) errors.password = "Use a password of 8 characters or more.";
    else if (password.length > 72) errors.password = "Use 72 characters or fewer for the password.";
    if (!a.terms) errors.terms = "Tick the box to continue.";
  }
  return errors;
}

/** The screen an address may show: the one asked for, or the first earlier one with an answer missing. */
export function allowedStep(asked: string | null, a: SignUpAnswers): SignUpStep {
  const wanted = SIGN_UP_STEPS.find((s) => s === asked) ?? "who";
  const missing = SIGN_UP_STEPS.slice(0, SIGN_UP_STEPS.indexOf(wanted)).find((s) => Object.keys(signUpErrors(s, a)).length > 0);
  return missing ?? wanted;
}

const SLIPS: Record<string, string> = {
  gmial: "gmail", gmai: "gmail", gamil: "gmail", gmal: "gmail", gnail: "gmail",
  yahooo: "yahoo", yaho: "yahoo",
  hotnail: "hotmail", hotmial: "hotmail",
  outlok: "outlook",
  rediffmial: "rediffmail", redifmail: "rediffmail",
};
const ENDINGS = ["con", "cmo", "comm", "co"];
const COM_ONLY = ["gmail", "yahoo", "hotmail", "outlook"];

/** "asha@gmail.com" for "asha@gmial.com", or "" when the address does not look mistyped. */
export function emailSuggestion(email: string): string {
  const match = /^([^\s@]+)@([^\s@.]+)\.([^\s@]+)$/.exec(email.trim());
  if (!match) return "";
  const [, user, domain, ending] = match;
  const provider = SLIPS[domain.toLowerCase()] ?? domain.toLowerCase();
  const fixed = COM_ONLY.includes(provider) && ENDINGS.includes(ending.toLowerCase()) ? "com" : ending;
  if (provider === domain.toLowerCase() && fixed === ending) return "";
  return `${user}@${provider}.${fixed}`;
}
