/**
 * Hittica seed catalog — 18 products, 3 per category.
 * Prices are whole cents. Images resolve to /images/products/<slug>.(jpg|svg).
 */

export type CatalogCategory =
  | "BELTS"
  | "WALLETS"
  | "BAGS"
  | "JACKETS"
  | "SHOES"
  | "SANDALS";

export type CatalogColor = "Cognac" | "Obsidian Black" | "Espresso" | "Tan";

export interface CatalogProduct {
  slug: string;
  sku: string;
  name: string;
  category: CatalogCategory;
  price: number;
  compareAt?: number;
  description: string;
  material: string;
  color: CatalogColor;
  sizes: string[];
  stock: number;
  featured?: boolean;
  /** Search phrase used to source a matching Unsplash photo */
  photoQuery: string;
}

const BELT_SIZES = ["30", "32", "34", "36", "38", "40", "42"];
const ONE_SIZE = ["One Size"];
const JACKET_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const SHOE_SIZES = ["7", "8", "9", "10", "11", "12"];

export const catalog: CatalogProduct[] = [
  // ───────── Belts ─────────
  {
    slug: "the-ranchero-belt",
    sku: "HT-BLT-001",
    name: "The Ranchero Belt",
    category: "BELTS",
    price: 18500,
    description:
      "A 38mm full-grain belt cut from a single hide and edge-burnished by hand over three passes. Finished with a solid brass roller buckle that ages to a soft antique glow.",
    material: "Full-grain vegetable-tanned leather, solid brass",
    color: "Cognac",
    sizes: BELT_SIZES,
    stock: 42,
    featured: true,
    photoQuery: "brown leather belt",
  },
  {
    slug: "obsidian-dress-belt",
    sku: "HT-BLT-002",
    name: "Obsidian Dress Belt",
    category: "BELTS",
    price: 14500,
    description:
      "A slim 30mm evening belt in smooth box calf with a matte gunmetal buckle. Lined in the same leather and saddle-stitched along the full length for a clean, quiet profile.",
    material: "Italian box calf, gunmetal-finish brass",
    color: "Obsidian Black",
    sizes: BELT_SIZES,
    stock: 55,
    photoQuery: "black leather belt",
  },
  {
    slug: "frontier-western-belt",
    sku: "HT-BLT-003",
    name: "Frontier Western Belt",
    category: "BELTS",
    price: 22500,
    compareAt: 26000,
    description:
      "A tapered Western belt with a hand-tooled floral border and a three-piece engraved buckle set. Made in espresso bridle leather that softens and darkens with every wear.",
    material: "English bridle leather, engraved nickel silver",
    color: "Espresso",
    sizes: BELT_SIZES,
    stock: 24,
    photoQuery: "western leather belt buckle",
  },

  // ───────── Wallets ─────────
  {
    slug: "atelier-bifold",
    sku: "HT-WLT-001",
    name: "Atelier Bifold",
    category: "WALLETS",
    price: 12500,
    description:
      "Eight card slots, two hidden pockets and a full-length bill compartment in a wallet that is only 9mm thick when full. Edges are painted and polished by hand.",
    material: "French calfskin",
    color: "Tan",
    sizes: ONE_SIZE,
    stock: 80,
    featured: true,
    photoQuery: "leather bifold wallet",
  },
  {
    slug: "noir-card-sleeve",
    sku: "HT-WLT-002",
    name: "Noir Card Sleeve",
    category: "WALLETS",
    price: 8500,
    description:
      "A minimal four-pocket card sleeve with a central slip for folded notes. Pebbled grain hides wear, and the saddle stitching keeps it intact for decades.",
    material: "Pebble-grain calfskin",
    color: "Obsidian Black",
    sizes: ONE_SIZE,
    stock: 120,
    photoQuery: "black leather card holder",
  },
  {
    slug: "drifter-long-wallet",
    sku: "HT-WLT-003",
    name: "Drifter Long Wallet",
    category: "WALLETS",
    price: 16500,
    description:
      "A tall, Western-style long wallet with a snap closure, twelve card slots and a zip coin pocket. Sized to fit a back pocket or the inside pocket of a jacket.",
    material: "Vegetable-tanned shoulder leather",
    color: "Cognac",
    sizes: ONE_SIZE,
    stock: 38,
    photoQuery: "brown leather long wallet",
  },

  // ───────── Bags ─────────
  {
    slug: "the-saddle-tote",
    sku: "HT-BAG-001",
    name: "The Saddle Tote",
    category: "BAGS",
    price: 59500,
    description:
      "A structured everyday tote with a reinforced base, an unlined interior that shows off the hide, and handles shaped from a single strap. Fits a 15-inch laptop.",
    material: "Full-grain saddle leather",
    color: "Cognac",
    sizes: ONE_SIZE,
    stock: 14,
    featured: true,
    photoQuery: "leather tote bag",
  },
  {
    slug: "midnight-weekender",
    sku: "HT-BAG-002",
    name: "Midnight Weekender",
    category: "BAGS",
    price: 65000,
    description:
      "A 45-litre travel holdall with a full-length brass zip, a detachable padded shoulder strap and protective base studs. Lined in cotton twill with a separate shoe pocket.",
    material: "Waxed full-grain leather, solid brass hardware",
    color: "Obsidian Black",
    sizes: ONE_SIZE,
    stock: 9,
    featured: true,
    photoQuery: "black leather duffle bag",
  },
  {
    slug: "mesa-crossbody",
    sku: "HT-BAG-003",
    name: "Mesa Crossbody",
    category: "BAGS",
    price: 34500,
    compareAt: 39500,
    description:
      "A compact crossbody with a fold-over flap, a magnetic closure and an adjustable strap. Just big enough for a phone, keys and the Noir Card Sleeve.",
    material: "Milled calfskin",
    color: "Tan",
    sizes: ONE_SIZE,
    stock: 26,
    photoQuery: "leather crossbody bag",
  },

  // ───────── Jackets ─────────
  {
    slug: "the-outlaw-rider",
    sku: "HT-JKT-001",
    name: "The Outlaw Rider",
    category: "JACKETS",
    price: 65000,
    description:
      "A double-rider jacket in heavyweight lambskin with an asymmetric zip, snap lapels and a belted waist. Cut close through the body and lined in quilted silk-blend satin.",
    material: "1.2mm lambskin, YKK Excella zips",
    color: "Obsidian Black",
    sizes: JACKET_SIZES,
    stock: 12,
    featured: true,
    photoQuery: "black leather jacket",
  },
  {
    slug: "ranch-trucker-jacket",
    sku: "HT-JKT-002",
    name: "Ranch Trucker Jacket",
    category: "JACKETS",
    price: 58500,
    description:
      "A trucker jacket rebuilt in supple suede with a shearling-lined collar, pleated chest pockets and adjustable waist tabs. Made to be worn hard and passed down.",
    material: "Goat suede, natural shearling collar",
    color: "Tan",
    sizes: JACKET_SIZES,
    stock: 15,
    photoQuery: "suede trucker jacket",
  },
  {
    slug: "espresso-field-jacket",
    sku: "HT-JKT-003",
    name: "Espresso Field Jacket",
    category: "JACKETS",
    price: 62500,
    description:
      "A four-pocket field jacket in waxed cowhide with a corduroy-trimmed collar and storm cuffs. The leather picks up scuffs and creases that make it more personal over time.",
    material: "Waxed cowhide, cotton corduroy",
    color: "Espresso",
    sizes: JACKET_SIZES,
    stock: 11,
    photoQuery: "brown leather jacket",
  },

  // ───────── Shoes ─────────
  {
    slug: "the-cattleman-boot",
    sku: "HT-SHO-001",
    name: "The Cattleman Boot",
    category: "SHOES",
    price: 54500,
    description:
      "A Goodyear-welted Western boot with a 1.5-inch stacked leather heel, a snip toe and a 12-inch shaft with six rows of decorative stitching. Built on a leather sole you can resole.",
    material: "Calfskin vamp, leather sole, stacked heel",
    color: "Cognac",
    sizes: SHOE_SIZES,
    stock: 20,
    featured: true,
    photoQuery: "leather cowboy boots",
  },
  {
    slug: "obsidian-chelsea",
    sku: "HT-SHO-002",
    name: "Obsidian Chelsea",
    category: "SHOES",
    price: 42500,
    description:
      "A sleek Chelsea boot in polished calf with tonal elastic gussets and a Blake-stitched leather sole. Slim enough for tailoring, tough enough for the street.",
    material: "Polished calf, leather sole",
    color: "Obsidian Black",
    sizes: SHOE_SIZES,
    stock: 28,
    photoQuery: "black chelsea boots",
  },
  {
    slug: "heritage-penny-loafer",
    sku: "HT-SHO-003",
    name: "Heritage Penny Loafer",
    category: "SHOES",
    price: 36500,
    compareAt: 41000,
    description:
      "A hand-sewn penny loafer with an apron toe and a flexible leather sole. Unlined across the vamp so it breaks in quickly and moulds to your foot.",
    material: "Burnished calfskin, leather sole",
    color: "Espresso",
    sizes: SHOE_SIZES,
    stock: 32,
    photoQuery: "brown leather loafers",
  },

  // ───────── Sandals ─────────
  {
    slug: "sonora-slide",
    sku: "HT-SND-001",
    name: "Sonora Slide",
    category: "SANDALS",
    price: 14500,
    description:
      "A single-strap slide with a cushioned, leather-lined footbed and a natural rubber outsole. The strap is cut from one piece of vegetable-tanned hide.",
    material: "Vegetable-tanned leather, natural rubber",
    color: "Tan",
    sizes: SHOE_SIZES,
    stock: 45,
    photoQuery: "leather slide sandals",
  },
  {
    slug: "desert-fisherman",
    sku: "HT-SND-002",
    name: "Desert Fisherman",
    category: "SANDALS",
    price: 19500,
    description:
      "A woven fisherman sandal with a closed toe and a buckled heel strap, set on a stitched leather midsole. Breathable enough for summer, structured enough for the city.",
    material: "Hand-woven calfskin, leather midsole",
    color: "Cognac",
    sizes: SHOE_SIZES,
    stock: 22,
    featured: true,
    photoQuery: "woven leather sandals",
  },
  {
    slug: "noir-strap-sandal",
    sku: "HT-SND-003",
    name: "Noir Strap Sandal",
    category: "SANDALS",
    price: 16500,
    description:
      "A double-strap sandal with adjustable brass buckles and a contoured cork-and-leather footbed that shapes to your stride.",
    material: "Smooth calfskin, cork footbed, brass buckles",
    color: "Obsidian Black",
    sizes: SHOE_SIZES,
    stock: 30,
    photoQuery: "black leather sandals",
  },
];
