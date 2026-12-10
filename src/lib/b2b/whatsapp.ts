/* WhatsApp helpers for the B2B quote journey — client-safe. */

/**
 * Normalises a Hittica Business number to wa.me digits (country code first, no "+", spaces or
 * leading zeros). Returns null when it can't be a dialable number (8–15 digits, per E.164).
 */
export function normalizeWhatsAppNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let digits = raw.replace(/[\s().-]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (!/^\+?\d+$/.test(digits)) return null;
  digits = digits.replace(/^\+/, "");
  if (/^0/.test(digits)) return null;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export interface QuoteMessageInput {
  /** Trusted Hittica product data (never buyer-supplied) */
  title?: string | null;
  reference?: string | null;
  url?: string | null;
  quantity?: number | string | null;
  country?: string | null;
  /** Buyer name/company — only included when the buyer explicitly opts in */
  from?: string | null;
}

/** The pre-filled WhatsApp message. The buyer can edit it before sending. */
export function quoteMessage(input: QuoteMessageInput = {}): string {
  const quantity = input.quantity ? String(input.quantity).trim() : "";
  const country = input.country?.trim() ?? "";
  const tail = [
    quantity ? `My approximate quantity is ${quantity}` : "",
    country ? `${quantity ? "and " : "My "}destination is ${country}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const head = input.title
    ? `Hello Hittica, I would like a B2B quote for ${input.title}${input.reference ? `, reference ${input.reference}` : ""}.`
    : "Hello Hittica, I would like to ask about a B2B quote.";
  return [head, tail ? `${tail}.` : "", input.from?.trim() ? `This is ${input.from.trim()}.` : "", input.url && /^https?:\/\//.test(input.url) ? `Product page: ${input.url}` : ""].filter(Boolean).join(" ");
}

export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");

/** Absolute Hittica URL for a path, so the message always links back to the catalogue. */
export const publicUrl = (path: string) => `${SITE}${path}`;
