import "server-only";
import { validSubcategory, b2bCategory, type B2BSpec } from "@/lib/b2b/taxonomy";

/*
 * Validation of the public B2B listing copy. Shared by the ZIP importer and the admin editor,
 * so nothing reaches a public page without passing the same rules. Mirrors `checked_listing`
 * in the staff tool (hittica_b2b.py).
 */

/** Supplier, pricing or contact signals that must never appear in public copy. */
const PRIVATE_TEXT =
  /https?:\/\/|www\.|wa\.me|[<>@]|\b(?:[\w-]+\.)+(?:com|in|net|org|shop|store)\b|\bTM-[A-Z0-9]+(?:-[A-Z0-9]+)+\b|[₹€$£]\s*\d|\b(?:USD|INR|GBP|EUR)\s*\d|\+?\d(?:[ .()-]*\d){9,14}(?!\d)/i;
/** Order terms belong in the quote, not in specification labels. */
const QUOTE_TERMS = /\b(?:moq|minimum order|lead[- ]?time|price|pricing|availability|sku|article(?: no)?|manufacturer|supplier|contact)\b/i;
/**
 * Supplier identities stay in private staff records (mirrors `blockedTerms` in the staff tool's
 * sellers.json). Spellings tolerate dots, spaces and hyphens: "T.M. Exports", "T. M. Exports",
 * "TM-Exports", "STAN Leather", "stanleather". A bare uppercase "STAN" is also refused;
 * ordinary words such as "standard" or "stance" are not affected.
 */
const SUPPLIER_NAMES = [
  /(?<![a-z])t[\s.\-_]*m[\s.\-_]*exports?(?:[\s.\-_]*india)?(?![a-z])/i,
  /(?<![a-z])stan[\s.\-_]*leather/i,
];
const SUPPLIER_NAME_CASE_SENSITIVE = /(?<![A-Za-z])STAN(?![A-Za-z])/;
const mentionsSupplier = (text: string) => SUPPLIER_NAMES.some((re) => re.test(text)) || SUPPLIER_NAME_CASE_SENSITIVE.test(text);

export class ListingError extends Error {}

export function checkedText(value: unknown, min: number, max: number, field: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < min || text.length > max) throw new ListingError(`${field} must be ${min} to ${max} characters.`);
  if (PRIVATE_TEXT.test(text) || mentionsSupplier(text)) {
    throw new ListingError(`${field} contains supplier, pricing or contact information. Edit the public copy.`);
  }
  return text;
}

function lines(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8) throw new ListingError(`Use up to eight ${field.toLowerCase()} lines.`);
  return value.map((line) => checkedText(line, 1, 240, field));
}

function specs(value: unknown): B2BSpec[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) throw new ListingError("Use up to twenty specification rows.");
  return value.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new ListingError("Each specification needs a label and value.");
    const keys = Object.keys(row);
    if (keys.some((k) => k !== "label" && k !== "value")) throw new ListingError("Specifications accept only a label and a value.");
    const r = row as Record<string, unknown>;
    const label = checkedText(r.label, 1, 60, "Specification label");
    if (QUOTE_TERMS.test(label)) throw new ListingError("Keep order terms and supplier references out of the specifications.");
    return { label, value: checkedText(r.value, 1, 240, "Specification value") };
  });
}

export interface ListingCopy {
  title: string;
  summary: string;
  description: string;
  highlights: string[];
  customization: string[];
  specifications: B2BSpec[];
}

/** Validates the editable catalogue text; returns only the known, cleaned fields. */
export function parseListingCopy(value: Record<string, unknown>): ListingCopy {
  return {
    title: checkedText(value.title, 2, 120, "Title"),
    summary: checkedText(value.summary, 10, 420, "Summary"),
    description: checkedText(value.description, 20, 2800, "Description"),
    highlights: lines(value.highlights, "Highlights"),
    customization: lines(value.customization, "Customization"),
    specifications: specs(value.specifications),
  };
}

export function parseCategory(category: unknown, subcategory: unknown): { category: string; subcategory: string | null } {
  if (typeof category !== "string" || !b2bCategory(category)) throw new ListingError("Choose a B2B category.");
  const sub = subcategory === null || subcategory === undefined || subcategory === "" ? null : subcategory;
  if (sub !== null && (typeof sub !== "string" || !validSubcategory(category, sub))) {
    throw new ListingError("That subcategory does not belong to the chosen category.");
  }
  return { category, subcategory: sub as string | null };
}
