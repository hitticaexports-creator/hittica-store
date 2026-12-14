/*
 * Homepage / founders imagery registry. Each slot is a real photo (with its source recorded) or null (placeholder).
 * Rule: generic/editorial photography is always labelled as such and never presented as a Hittica product or as
 * Hittica staff; only `kind: "product"` entries may come from Hittica's approved catalogue.
 *
 * Current set: three Pexels photos (Pexels licence: free for commercial use, attribution not required but kept here).
 * Photographers per the live Pexels pages (confirmed by Codex QA): Vlada Karpovich (4452514, 4452630), Barbara Olsen (7883171).
 * Pexels licence needs no attribution; it is shown anyway. Optimised copies live in public/images/partners/. (The Unsplash connector still refuses: "email not confirmed".)
 */
export interface PartnerPhoto {
  id: string;
  label: string;
  kind: "editorial" | "product";
  src: string | null;
  credit: string | null;
  /** Where the photo was taken from (the Pexels photo page). */
  sourceUrl: string | null;
  source: "Pexels" | "Unsplash" | null;
  licence: string | null;
  alt: string;
  /** CSS object-position so crops keep the subject. */
  focus?: string;
}

const LICENCE = "Pexels License (free commercial use): https://www.pexels.com/legal-pages/license/";
const slot = (id: string, label: string, alt: string): PartnerPhoto => ({ id, label, kind: "editorial", src: null, credit: null, sourceUrl: null, source: null, licence: null, alt });
const pexels = (id: string, label: string, alt: string, file: string, pexelsId: number, credit: string, focus?: string): PartnerPhoto => ({
  id, label, kind: "editorial", src: `/images/partners/${file}.webp`, credit, sourceUrl: `https://www.pexels.com/photo/${pexelsId}/`, source: "Pexels", licence: LICENCE, alt, focus,
});

export const PHOTOS = {
  craftStill: pexels("craft-still-life", "Leather craft still life", "Handmade tan leather wallets and card holders on a rustic wooden table beside leatherworking tools", "leather-craft-still-life", 4452630, "Vlada Karpovich", "50% 45%"),
  workshop: pexels("workshop", "In the workshop", "A leatherworker's hands marking dark leather with a stitching awl on a workshop table", "workshop-stitching-awl", 4452514, "Vlada Karpovich", "42% 60%"),
  saddlery: pexels("saddlery", "Saddlery detail", "Close view of a tooled brown leather western saddle with a patterned saddle blanket", "tooled-leather-saddle", 7883171, "Barbara Olsen", "55% 40%"),
} as const;
export const placeholderSlot = slot; // for adding a slot that has no photo yet
