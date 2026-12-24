/**
 * A bureau's client with no number or email of its own uses the bureau's current ones at the
 * time they are shown (spec 12.2). Older clients each hold a copy made on the day they were
 * added, so a value equal to the bureau's counts as "the bureau's" and follows it.
 */
import type { Prisma } from "@prisma/client";
import { normalisePhone } from "./phone";

export interface Contacts {
  contactPhone?: string | null;
  contactEmail?: string | null;
}

/** An administrator's blank bureau phone was stored as this. It is not a number. */
const NO_PHONE = "Not provided";

const phoneKey = (value: string | null | undefined) => (value ? normalisePhone(value) ?? value.trim() : "");
const emailKey = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

export const isBureauPhone = (value: string | null | undefined, bureau: Contacts) =>
  phoneKey(value) !== "" && phoneKey(value) === phoneKey(bureau.contactPhone);
export const isBureauEmail = (value: string | null | undefined, bureau: Contacts) =>
  emailKey(value) !== "" && emailKey(value) === emailKey(bureau.contactEmail);

/** What a client stores: only a number or email typed for that client, never the bureau's own. */
export function ownContact(typed: Contacts, bureau: Contacts): { contactPhone: string | null; contactEmail: string | null } {
  return {
    contactPhone: typed.contactPhone && !isBureauPhone(typed.contactPhone, bureau) ? typed.contactPhone : null,
    contactEmail: typed.contactEmail && !isBureauEmail(typed.contactEmail, bureau) ? typed.contactEmail : null,
  };
}

/**
 * The row with the contact details that apply to it: the profile's own, else for a bureau's
 * client the bureau's. The bureau's numbers are taken off the nested bureau, so they can only
 * leave as the client's contact, under the same rule as anyone's. Call before sanitising.
 */
export function withBureauContact<T extends Contacts & { userId?: string | null; managedByBureau?: object | null }>(row: T): T {
  const bureau = row.managedByBureau as Contacts | null | undefined;
  if (!bureau) return row;
  const { contactPhone, contactEmail, ...publicBureau } = bureau;
  const offline = row.userId === null;
  return {
    ...row,
    managedByBureau: publicBureau,
    ...(offline
      ? {
          contactPhone: row.contactPhone || (contactPhone === NO_PHONE ? null : normalisePhone(contactPhone ?? "") ?? contactPhone ?? null),
          contactEmail: row.contactEmail || contactEmail || null,
        }
      : {}),
  };
}

/**
 * When a bureau's phone or email changes, clients holding a copy of the old value go back to
 * using the bureau's. Run in the same transaction as the change.
 */
export async function clearCopiedContacts(tx: Prisma.TransactionClient, bureauId: string, before: Contacts, after: Contacts) {
  const clients = { managedByBureauId: bureauId, userId: null };
  if (before.contactPhone && after.contactPhone !== undefined && phoneKey(before.contactPhone) !== phoneKey(after.contactPhone)) {
    const copies = Array.from(new Set([before.contactPhone, phoneKey(before.contactPhone)]));
    await tx.candidateProfile.updateMany({ where: { ...clients, contactPhone: { in: copies } }, data: { contactPhone: null } });
  }
  if (before.contactEmail && after.contactEmail !== undefined && emailKey(before.contactEmail) !== emailKey(after.contactEmail)) {
    await tx.candidateProfile.updateMany({
      where: { ...clients, contactEmail: { equals: before.contactEmail, mode: "insensitive" } },
      data: { contactEmail: null },
    });
  }
}
