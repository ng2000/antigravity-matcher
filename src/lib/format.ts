/**
 * Small pure formatters shared by the matching code and the tier list. Nothing here imports
 * another project file, so both can use it without importing each other.
 */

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

/** Heights below this are "not answered" (a new profile stores 0). */
export const MIN_HEIGHT_CM = 120;

/** `5'7" (170 cm)`, or nothing when the height has not been given. */
export function formatHeight(cm: number | null | undefined): string {
  if (typeof cm !== "number" || !(cm >= MIN_HEIGHT_CM)) return "";
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}" (${cm} cm)`;
}

/** `5'7"` for cards and chips, or nothing when the height has not been given. */
export function formatHeightShort(cm: number | null | undefined): string {
  return formatHeight(cm).split(" (")[0];
}

export function formatIncome(lakhs: number): string {
  if (lakhs <= 0) return "Not disclosed";
  return `₹${lakhs} LPA`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "14 March 1996" from "1996-03-14". Written out by hand so the server and the phone always agree. */
export function formatDate(isoDate: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate ?? "");
  if (!m) return "";
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${Number(m[1])}` : "";
}
