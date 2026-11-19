/* Category metadata shared by server and client. */

export const CATEGORIES = [
  { key: "BELTS", slug: "belts", label: "Belts", long: "Leather Belts", blurb: "Edge-burnished, single-hide straps with solid brass." },
  { key: "WALLETS", slug: "wallets", label: "Wallets", long: "Wallets", blurb: "Slim carry, hand-painted edges, built for decades." },
  { key: "BAGS", slug: "bags", label: "Bags", long: "Bags", blurb: "Totes, holdalls and crossbodies in saddle leather." },
  { key: "JACKETS", slug: "jackets", label: "Jackets", long: "Jackets", blurb: "Riders, truckers and field coats that wear in, not out." },
  { key: "SHOES", slug: "shoes", label: "Shoes", long: "Shoes & Boots", blurb: "Goodyear-welted boots and hand-sewn loafers." },
  { key: "SANDALS", slug: "sandals", label: "Sandals", long: "Sandals", blurb: "Vegetable-tanned straps on cork and leather beds." },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

export function categoryBySlug(slug: string) {
  return CATEGORIES.find((c) => c.slug === slug.toLowerCase());
}

export function categoryByKey(key: string) {
  return CATEGORIES.find((c) => c.key === key);
}

export const COLOR_SWATCH: Record<string, string> = {
  Cognac: "#9A5B25",
  "Obsidian Black": "#141414",
  Espresso: "#3B2416",
  Tan: "#B98A5A",
};

/** Free shipping threshold in cents. */
export const FREE_SHIPPING_THRESHOLD = 25000;
