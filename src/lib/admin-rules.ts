/** Rules of the administrator's account and review tools. Pure. */
import { normalisePhone } from "@/lib/phone";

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
