/*
 * Homepage / founders imagery registry. Each slot is either a real photo (with its source recorded) or null
 * (placeholder). Rule: generic/editorial photography is always labelled as such and never presented as a
 * Hittica product; only `kind: "product"` entries may come from Hittica's approved catalogue.
 *
 * STATUS: no photo is set. The Unsplash connector refuses every call ("Your email address has not been
 * confirmed"), and Hittica's approved product images are not available to this build. To fill a slot, save the
 * file under public/images/partners/ and set `src`, `credit` (photographer), `sourceUrl`, `licence`.
 */
export interface PartnerPhoto {
  id: string;
  label: string;
  kind: "editorial" | "product";
  src: string | null;
  credit: string | null;
  sourceUrl: string | null;
  licence: string | null;
  alt: string;
}

const slot = (id: string, label: string, alt: string): PartnerPhoto => ({ id, label, kind: "editorial", src: null, credit: null, sourceUrl: null, licence: null, alt });

export const PHOTOS = {
  heroWorkshop: slot("hero-workshop", "Workshop, hand finishing", "Hands stitching a leather piece at a workshop bench"),
  heroBelt: slot("hero-belt", "Belt detail", "Close detail of a leather belt and buckle"),
  heroSaddlery: slot("hero-saddlery", "Saddlery", "Leather saddlery and tack"),
  founders: slot("founders", "Founder at the bench", "A maker working with leather"),
} as const;
