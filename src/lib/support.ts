/** Requests from signed-out visitors: a forgotten password, or a message from the contact page. Pure. */
import { z } from "zod";
import { dateSchema } from "@/lib/profile-rules";

/** One reply whether or not the account exists. */
export const RESET_REPLY =
  "Request received. We will call the phone number on your profile to confirm it is you. This usually takes a day. If the profile has no phone number, we cannot reset the password.";
export const CONTACT_REPLY = "Message received. We will reply on the phone number or email you gave.";

const EMAIL_MESSAGE = "Enter an email address like name@example.com.";
const email = z.string({ error: EMAIL_MESSAGE }).trim().toLowerCase().email(EMAIL_MESSAGE).max(254, EMAIL_MESSAGE);
const PHONE = "Enter a phone number.";
const phone = z.string({ error: PHONE }).trim().max(24, PHONE).regex(/^[+\d][\d\s\-.()]{5,}$/, PHONE).optional().or(z.literal(""));
const NAME = "Enter your name.";
const MESSAGE = "Write a message of up to 2000 characters.";

export const supportSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("PASSWORD_RESET"), email, dateOfBirth: dateSchema, phone }),
    z
      .object({
        kind: z.literal("CONTACT"),
        name: z.string({ error: NAME }).trim().min(2, NAME).max(100, NAME),
        email: email.optional().or(z.literal("")),
        phone,
        message: z.string({ error: MESSAGE }).trim().min(1, MESSAGE).max(2000, MESSAGE),
      })
      .refine((data) => data.email || data.phone, { message: "Enter a phone number or email we can reply on.", path: ["reply"] }),
  ],
  { error: "Something went wrong. Reload the page and try again." }
);

/**
 * The number on a member's profile, the only one an administrator may call before a password
 * reset. Blank, or the old "Not provided" text, means there is none.
 */
export function profilePhone(stored: string | null | undefined): string {
  const value = (stored ?? "").trim();
  return value.replace(/\D/g, "").length >= 6 ? value : "";
}
