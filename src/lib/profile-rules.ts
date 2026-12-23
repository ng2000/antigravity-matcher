import { randomBytes } from "node:crypto";
import { z } from "zod";
import { calcAge } from "@/lib/matching";
import { minimumAge } from "@/lib/constants";

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && date <= new Date();
  }, "Enter a valid date of birth.");

/** Legal marriageable age in India: 21 for men, 18 for women. */
export function ageProblem(dateOfBirth: string, gender: string): string | null {
  const age = calcAge(dateOfBirth);
  const minimum = minimumAge(gender);
  if (age < minimum) {
    return `${gender === "Male" ? "Men" : "Women"} must be at least ${minimum} years old to have a profile on Sutra.`;
  }
  if (age > 90) return "Check the year of birth.";
  return null;
}

export function newProfileCode(): string {
  return `SUT-${randomBytes(4).toString("hex").toUpperCase()}`;
}
