/**
 * Phone numbers: one way to store them, one way to show them. Pure, so the same check runs on
 * the screen before sending and on the server before saving.
 */

export const PHONE_MESSAGE = "Enter a 10 digit mobile number, or add the country code, for example +971 50 123 4567.";

/**
 * The number as it is stored, or null when it cannot be one.
 *
 * Spaces, hyphens, dots and brackets are dropped. Ten digits, with or without a leading 0 or
 * +91, become +91XXXXXXXXXX. Any other number needs "+" and a country code, 8 to 15 digits in
 * all, and is stored as "+" and the digits.
 */
export function normalisePhone(input: string | null | undefined): string | null {
  const value = (input ?? "").replace(/[\s\-.()]/g, "");
  if (/^\d{10}$/.test(value)) return `+91${value}`;
  if (/^0\d{10}$/.test(value)) return `+91${value.slice(1)}`;
  // "+91 098765 43210": the 0 belongs to the way the number is dialled inside India.
  if (/^\+910\d{10}$/.test(value)) return `+91${value.slice(4)}`;
  if (/^\+\d{8,15}$/.test(value)) return value;
  return null;
}

/**
 * The number as people read it: "+91 98765 43210" for an Indian number, and the stored text for
 * anything else. Numbers saved before this rule are tidied here when shown, and rewritten at
 * their next save.
 */
export function formatPhone(stored: string | null | undefined): string {
  const shown = (stored ?? "").trim();
  const indian = /^\+91(\d{5})(\d{5})$/.exec(normalisePhone(shown) ?? "");
  return indian ? `+91 ${indian[1]} ${indian[2]}` : shown;
}

/**
 * The digits for a WhatsApp link (https://wa.me/ followed by these): the country code and the
 * number with no plus sign. Null for an older stored value that has no country code and is not
 * ten digits, because the link would open someone else's number.
 */
export function whatsappDigits(stored: string | null | undefined): string | null {
  const number = normalisePhone(stored);
  return number ? number.slice(1) : null;
}
