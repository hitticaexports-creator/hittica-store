import "server-only";
import { CATEGORIES } from "@/lib/categories";
import { dollarsToCents } from "@/lib/admin/api";
import { cleanSwatches } from "@/lib/swatch";
import type { ProductCategory } from "@/generated/prisma/enums";

export interface VariantInput {
  id: string | null;
  color: string;
  size: string;
  sku: string;
  stock: number;
}

export interface ProductInput {
  name: string;
  slug: string;
  sku: string;
  description: string;
  category: ProductCategory;
  price: number;
  compareAt: number | null;
  material: string | null;
  images: string[];
  /** Catalog Cover (local image path) or null */
  coverImage: string | null;
  /** Approved swatch hex per color (only colors that have variants) */
  colorSwatches: Record<string, string>;
  featured: boolean;
  heroFeatured: boolean;
  isActive: boolean;
  variants: VariantInput[];
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Local images only: uploaded files or bundled placeholders. */
const isLocalImage = (s: string) =>
  /^\/(uploads|images)\/[A-Za-z0-9._\-/]+\.(jpe?g|png|webp|avif|gif|svg)$/i.test(s) && !s.includes("..");

/** Validate an admin product payload. Never trusts client totals (stock is summed here). */
export function parseProductInput(body: Record<string, unknown>, maxImages = 12): { ok: true; data: ProductInput } | { ok: false; error: string } {
  const name = text(body.name, 120);
  if (name.length < 2) return { ok: false, error: "Give the piece a name." };

  const slug = slugify(text(body.slug, 120) || name);
  if (!slug) return { ok: false, error: "The URL slug is empty." };

  const sku = text(body.sku, 40).toUpperCase().replace(/\s+/g, "-");
  if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(sku)) return { ok: false, error: "SKU: use letters, numbers and dashes (e.g. HT-BEL-004)." };

  const description = text(body.description, 4000);
  if (description.length < 10) return { ok: false, error: "Add a description (10+ characters)." };

  const category = CATEGORIES.find((c) => c.key === body.category)?.key as ProductCategory | undefined;
  if (!category) return { ok: false, error: "Choose a category." };

  const price = dollarsToCents(body.price);
  if (!price || price < 100) return { ok: false, error: "Price must be at least $1." };
  const compareAt = dollarsToCents(body.compareAt);
  if (compareAt !== null && compareAt <= price) return { ok: false, error: "Compare-at price must be higher than the price (or leave it blank)." };

  const images = (Array.isArray(body.images) ? body.images : [])
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim())
    .filter(isLocalImage)
    .slice(0, maxImages);

  const rawVariants = Array.isArray(body.variants) ? body.variants : [];
  if (rawVariants.length === 0) return { ok: false, error: "Add at least one variant (color × size)." };
  if (rawVariants.length > 200) return { ok: false, error: "Too many variants." };

  const variants: VariantInput[] = [];
  const combos = new Set<string>();
  const skus = new Set<string>([sku]);
  for (const [i, raw] of rawVariants.entries()) {
    const v = (raw ?? {}) as Record<string, unknown>;
    const color = text(v.color, 40);
    const size = text(v.size, 20) || "One Size";
    const vSku = text(v.sku, 60).toUpperCase().replace(/\s+/g, "-");
    const stock = Number(v.stock);
    const row = `Variant ${i + 1}`;
    if (!color) return { ok: false, error: `${row}: add a color.` };
    if (!/^[A-Z0-9][A-Z0-9-]{1,59}$/.test(vSku)) return { ok: false, error: `${row}: SKU needs letters, numbers and dashes.` };
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return { ok: false, error: `${row}: stock must be a whole number ≥ 0.` };
    const combo = `${color.toLowerCase()}|${size.toLowerCase()}`;
    if (combos.has(combo)) return { ok: false, error: `${row}: ${color} / ${size} is listed twice.` };
    if (skus.has(vSku)) return { ok: false, error: `${row}: SKU ${vSku} is used more than once.` };
    combos.add(combo);
    skus.add(vSku);
    variants.push({ id: typeof v.id === "string" && v.id ? v.id : null, color, size, sku: vSku, stock });
  }

  return {
    ok: true,
    data: {
      name,
      slug,
      sku,
      description,
      category,
      price,
      compareAt,
      material: text(body.material, 120) || null,
      images,
      coverImage: typeof body.coverImage === "string" && isLocalImage(body.coverImage.trim()) ? body.coverImage.trim() : null,
      colorSwatches: cleanSwatches(body.colorSwatches, [...new Set(variants.map((v) => v.color))]),
      featured: body.featured === true,
      heroFeatured: body.heroFeatured === true,
      isActive: body.isActive !== false,
      variants,
    },
  };
}

/** Denormalized product columns derived from its variants. */
export function productRollup(variants: VariantInput[]) {
  return {
    stock: variants.reduce((n, v) => n + v.stock, 0),
    color: variants[0]?.color ?? null,
    sizes: [...new Set(variants.map((v) => v.size))],
  };
}
