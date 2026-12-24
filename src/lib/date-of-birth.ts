/** The Day, Month and Year boxes of DateOfBirthField, turned into "YYYY-MM-DD" or a reason. */
import { minimumAge } from "@/lib/constants";
import { calcAge } from "@/lib/matching";

export interface DateParts {
  day: string;
  month: string;
  year: string;
}

export const NOT_A_DATE = "Enter a real date, for example 14 3 1996.";

export function partsOf(iso: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? { year: match[1], month: String(Number(match[2])), day: String(Number(match[3])) } : { day: "", month: "", year: "" };
}

export function readDate({ day, month, year }: DateParts): { iso: string; error: string } {
  if (!day && !month && !year) return { iso: "", error: "Enter the date of birth." };
  if (!day || !month || !year) return { iso: "", error: NOT_A_DATE };
  if (!/^\d{4}$/.test(year)) return { iso: "", error: "Enter the year as four digits, for example 1996." };
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return { iso: "", error: NOT_A_DATE };
  return { iso: `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, error: "" };
}

/** "14 March 1996. Age 30." */
export function echoDate(iso: string, age: number) {
  const date = new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `${date}. Age ${age}.`;
}

/** Legal marriageable age in India: 21 for grooms, 18 for brides. */
export function ageProblem(dateOfBirth: string, gender: string): string | null {
  const age = calcAge(dateOfBirth);
  if (age < minimumAge(gender)) {
    return gender === "Male"
      ? "Grooms must be 21 or older. Check the year of birth."
      : "Brides must be 18 or older. Check the year of birth.";
  }
  if (age > 90) return "Check the year of birth.";
  return null;
}
