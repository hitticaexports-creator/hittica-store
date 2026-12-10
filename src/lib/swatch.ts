/* Color swatches — client-safe. One approved hex per product color (Product.colorSwatches). */
import { COLOR_SWATCH } from "@/lib/categories";

export type SwatchMap = Record<string, string>;

const HEX = /^#[0-9a-f]{6}$/i;

/** "#a36a3a" / "A36A3A" / "#A36A3A" → "#A36A3A"; anything else → null. */
export function normalizeHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().replace(/^#?/, "#");
  return HEX.test(v) ? v.toUpperCase() : null;
}

/** Keep only valid hex values for colors the product actually has. */
export function cleanSwatches(value: unknown, colors: string[]): SwatchMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const out: SwatchMap = {};
  for (const color of colors) {
    const hex = normalizeHex(raw[color]);
    if (hex) out[color] = hex;
  }
  return out;
}

/** Saved product swatch → house palette → neutral grey. */
export function swatchHex(color: string, swatches?: SwatchMap): string {
  return swatches?.[color] ?? COLOR_SWATCH[color] ?? "#777777";
}
