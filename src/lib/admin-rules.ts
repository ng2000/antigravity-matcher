/** Rules of the administrator's account and review tools. Pure. */
import type { z } from "zod";
import { normalisePhone } from "@/lib/phone";

const NAMES: Record<string, string> = {
  fullName: "full name", accountName: "account holder's name", email: "email address", phone: "phone number", contactPhone: "phone number",
  contactEmail: "email address", password: "password", role: "account type", gender: "bride or groom answer", dateOfBirth: "date of birth",
  city: "city", state: "state", country: "country", religion: "religion", community: "community", profession: "profession", education: "education",
  managedByLabel: "answer to who the profile is for", businessName: "bureau name", licenseNumber: "registration number",
  description: "description", status: "status", verificationStatus: "review status", profileStatus: "visibility",
  resolutionNote: "note", about: "about text", heightCm: "height", motherTongue: "mother tongue", gotra: "gotra", birthPlace: "place of birth",
  college: "college", company: "company", annualIncomeLakhs: "income", fatherOccupation: "father's occupation", motherOccupation: "mother's occupation",
};

/**
 * The message for any rule that has none of its own, so no reply carries the validator's wording.
 * Pass it to safeParse as `{ error: plainError }`.
 */
export const plainError: z.core.$ZodErrorMap = (issue) => {
  const name = NAMES[String(issue.path?.at(-1) ?? "")] ?? "details";
  if (issue.code === "too_small" && issue.origin === "string") return `The ${name} needs at least ${issue.minimum} character${Number(issue.minimum) === 1 ? "" : "s"}.`;
  if (issue.code === "too_big" && issue.origin === "string") return `Keep the ${name} to ${issue.maximum} characters or fewer.`;
  return `Check the ${name}.`;
};

interface Contact {
  email?: string | null;
  phone?: string | null;
}

const phoneKey = (value: string | null | undefined) => normalisePhone(value) ?? (value ?? "").trim();
const emailKey = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

/**
 * What changing an account's sign-in details may also write on the member's profile. A contact
 * detail follows only while it still equals the old account value, and the name follows only on a
 * profile the member made for themselves.
 */
export function profileCopies(
  account: Contact,
  change: { fullName?: string; email?: string; phone?: string | null },
  profile: { managedByLabel: string; contactEmail: string | null; contactPhone: string | null }
) {
  return {
    ...(change.fullName !== undefined && profile.managedByLabel === "Self" ? { fullName: change.fullName } : {}),
    ...(change.email !== undefined && emailKey(profile.contactEmail) === emailKey(account.email) ? { contactEmail: emailKey(change.email) } : {}),
    ...(change.phone !== undefined && phoneKey(profile.contactPhone) === phoneKey(account.phone)
      ? { contactPhone: change.phone ? phoneKey(change.phone) : null }
      : {}),
  };
}
