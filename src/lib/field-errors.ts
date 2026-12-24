import { PHONE_MESSAGE } from "./phone";

/** What to say when an answer is refused and its rule has no message of its own. */
const FIELD_MESSAGES: Record<string, string> = {
  fullName: "Enter a full name, up to 100 characters.",
  accountName: "Enter your own name.",
  managedByLabel: "Select who this profile is for.",
  gender: "Select bride or groom.",
  dateOfBirth: "Enter the date of birth.",
  heightCm: "Choose a height.",
  maritalStatus: "Choose a marital status.",
  religion: "Choose a religion.",
  community: "Choose a community.",
  motherTongue: "Choose a mother tongue.",
  children: "Select yes or no for children.",
  city: "Enter a city.",
  cityId: "Choose the city from the list.",
  state: "Enter a state.",
  country: "Enter a country.",
  education: "Choose an education level.",
  college: "Keep the college name under 160 characters.",
  profession: "Enter a profession.",
  company: "Keep the company name under 160 characters.",
  annualIncomeLakhs: "Enter the yearly income in lakhs, as a whole number.",
  familyType: "Select a family type.",
  familyValues: "Select family values.",
  fatherOccupation: "Keep the father's occupation under 120 characters.",
  motherOccupation: "Keep the mother's occupation under 120 characters.",
  siblingsCount: "Select the number of brothers and sisters.",
  birthTimeStatus: "Select an answer about the birth time.",
  birthTime: "Enter the birth time again.",
  birthTimeBand: "Select the part of the day.",
  birthPlace: "Keep the birth place under 100 characters.",
  birthPlaceId: "Choose the birth place from the list.",
  birthPlaceCountry: "Choose the birth place again.",
  gotra: "Keep the gotra under 60 characters.",
  diet: "Select a diet.",
  drinking: "Select an answer about drinking.",
  smoking: "Select an answer about smoking.",
  about: "Keep the introduction under 1,500 characters.",
  contactPhone: PHONE_MESSAGE,
  phone: PHONE_MESSAGE,
  contactEmail: "Enter a valid contact email.",
  email: "Enter a valid email address.",
  password: "Use a password of 8 to 128 characters.",
  role: "Choose an account type.",
  status: "Choose a status from the list.",
  profileStatus: "Choose a status from the list.",
  verificationStatus: "Choose a status from the list.",
  planTier: "Choose a plan from the list.",
  shareHoroscope: "Choose yes or no.",
  visibleToBureaus: "Choose yes or no.",
  blurPhotos: "Choose yes or no.",
  hideContactInfo: "Choose yes or no.",
  businessName: "Enter the business name, 2 to 120 characters.",
  licenseNumber: "Keep the licence number under 100 characters.",
  resolutionNote: "Keep the note to 500 characters or fewer.",
  description: "Keep the description under 2,000 characters.",
};

export const INTEREST_LENGTH = "Keep each interest under 50 characters.";
export const INTEREST_COUNT = "Add up to 30 interests.";

/**
 * For `schema.safeParse(body, { error: plainError })`: a message written on the rule itself wins,
 * and every other rule gets the one for its field.
 */
export function plainError(issue: { path?: PropertyKey[] }): string {
  const path = issue.path ?? [];
  const names = path.filter((part): part is string => typeof part === "string");
  const name = names[names.length - 1] ?? "";
  if (name === "hobbies") return path.length > names.length ? INTEREST_LENGTH : INTEREST_COUNT;
  return FIELD_MESSAGES[name] ?? "Check the highlighted details.";
}
