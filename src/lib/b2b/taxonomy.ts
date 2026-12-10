/*
 * B2B catalogue taxonomy — client-safe. Slugs mirror `B2B_CATEGORIES` in the staff
 * tool (hittica_b2b.py); the importer refuses anything outside this list.
 */

export interface B2BSubcategory {
  slug: string;
  label: string;
}

export interface B2BCategory {
  slug: string;
  label: string;
  blurb: string;
  subcategories: B2BSubcategory[];
}

export const B2B_CATEGORIES: readonly B2BCategory[] = [
  { slug: "belts", label: "Belts", blurb: "Leather belts for retail ranges, uniforms and private label.", subcategories: [] },
  { slug: "wallets", label: "Wallets", blurb: "Slim and structured wallets, made to your specification.", subcategories: [] },
  { slug: "bags", label: "Bags", blurb: "Totes, holdalls and crossbodies for wholesale and branded collections.", subcategories: [] },
  { slug: "jackets", label: "Jackets", blurb: "Leather jackets and outerwear in the cuts and finishes you choose.", subcategories: [] },
  { slug: "shoes", label: "Shoes", blurb: "Leather shoes and boots, developed with your last and finish.", subcategories: [] },
  { slug: "sandals", label: "Sandals", blurb: "Leather sandals for seasonal ranges and private label.", subcategories: [] },
  {
    slug: "equestrian",
    label: "Equestrian",
    blurb: "Saddlery and tack for riding shops, stables and private-label ranges.",
    subcategories: [
      { slug: "saddles", label: "Saddles" },
      { slug: "english-saddles", label: "English Saddles" },
      { slug: "bridles-headgear", label: "Bridles & Headgear" },
      { slug: "saddle-pads", label: "Saddle Pads" },
      { slug: "horse-rugs", label: "Horse Rugs" },
      { slug: "horse-boots", label: "Horse Boots & Leg Protection" },
      { slug: "fly-veils", label: "Fly Veils" },
      { slug: "fly-masks", label: "Fly Masks" },
      { slug: "horse-harness-sets", label: "Horse Harness Sets" },
      { slug: "hay-nets", label: "Hay Nets" },
      { slug: "leather-belts-bags", label: "Leather Belts & Bags" },
    ],
  },
  {
    slug: "pet-products",
    label: "Pet Products",
    blurb: "Leather collars, leads, harnesses and coats for pet-care brands.",
    subcategories: [
      { slug: "dog-collars", label: "Dog Collars" },
      { slug: "dog-leads", label: "Dog Leads" },
      { slug: "dog-harnesses", label: "Dog Harnesses" },
      { slug: "dog-coats", label: "Dog Coats" },
    ],
  },
] as const;

export function b2bCategory(slug: string) {
  return B2B_CATEGORIES.find((c) => c.slug === slug);
}

export function b2bSubcategory(category: string, sub: string) {
  return b2bCategory(category)?.subcategories.find((s) => s.slug === sub);
}

/** True when `sub` is a valid child of `category` (null/empty means "no subcategory"). */
export function validSubcategory(category: string, sub: string | null) {
  if (!sub) return true;
  return !!b2bSubcategory(category, sub);
}

export const B2B_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type B2BStatus = (typeof B2B_STATUSES)[number];

export const ENQUIRY_STATUSES = ["NEW", "IN_PROGRESS", "QUOTED", "CLOSED"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const enquiryStatusLabel = (s: string) =>
  ({ NEW: "New", IN_PROGRESS: "In progress", QUOTED: "Quoted", CLOSED: "Closed" })[s] ?? s;

/** Public-facing listing — the only shape sent to browsers (no ids that matter, no import identity). */
export interface B2BListing {
  slug: string;
  reference: string;
  category: string;
  subcategory: string | null;
  title: string;
  summary: string;
  image: string;
}

export type B2BSpec = {
  label: string;
  value: string;
};

export interface B2BDetail extends B2BListing {
  description: string;
  highlights: string[];
  customization: string[];
  specifications: B2BSpec[];
}
