import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { B2BDetail, B2BListing, B2BSpec } from "@/lib/b2b/taxonomy";

/*
 * Public B2B reads. Only PUBLISHED listings are ever returned, and only whitelisted
 * fields (no id, import identity, supplier data — none is stored here anyway).
 * There is no price, stock or SKU in this model. Expire with tag "b2b".
 */

const LISTING = {
  slug: true,
  reference: true,
  category: true,
  subcategory: true,
  title: true,
  summary: true,
  image: true,
} as const;

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const specs = (v: unknown): B2BSpec[] =>
  Array.isArray(v)
    ? v.flatMap((row) =>
        row && typeof row.label === "string" && typeof row.value === "string" ? [{ label: row.label, value: row.value }] : [],
      )
    : [];

export async function getB2BListings(filter: { category?: string; subcategory?: string; limit?: number } = {}): Promise<B2BListing[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("b2b");
  return prisma.b2BProduct.findMany({
    where: {
      status: "PUBLISHED",
      ...(filter.category ? { category: filter.category } : {}),
      ...(filter.subcategory ? { subcategory: filter.subcategory } : {}),
    },
    select: LISTING,
    orderBy: { publishedAt: "desc" },
    take: filter.limit,
  });
}

/** Published listing counts per category and per subcategory ("category/sub"). */
export async function getB2BCounts(): Promise<Record<string, number>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("b2b");
  const rows = await prisma.b2BProduct.findMany({ where: { status: "PUBLISHED" }, select: { category: true, subcategory: true } });
  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[r.category] = (counts[r.category] ?? 0) + 1;
    if (r.subcategory) counts[`${r.category}/${r.subcategory}`] = (counts[`${r.category}/${r.subcategory}`] ?? 0) + 1;
  }
  return counts;
}

export async function getB2BProductBySlug(slug: string): Promise<B2BDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("b2b");
  const p = await prisma.b2BProduct.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { ...LISTING, description: true, highlights: true, customization: true, specifications: true },
  });
  if (!p) return null;
  return {
    slug: p.slug,
    reference: p.reference,
    category: p.category,
    subcategory: p.subcategory,
    title: p.title,
    summary: p.summary,
    image: p.image,
    description: p.description,
    highlights: strings(p.highlights),
    customization: strings(p.customization),
    specifications: specs(p.specifications),
  };
}

/** Map a DB row (admin preview) to the public detail shape. */
export function toDetail(p: {
  slug: string;
  reference: string;
  category: string;
  subcategory: string | null;
  title: string;
  summary: string;
  image: string;
  description: string;
  highlights: unknown;
  customization: unknown;
  specifications: unknown;
}): B2BDetail {
  return {
    slug: p.slug,
    reference: p.reference,
    category: p.category,
    subcategory: p.subcategory,
    title: p.title,
    summary: p.summary,
    image: p.image,
    description: p.description,
    highlights: strings(p.highlights),
    customization: strings(p.customization),
    specifications: specs(p.specifications),
  };
}

/** Published listing by public reference — used to pre-fill the quote form from a trusted source. */
export async function getB2BListingByReference(reference: string): Promise<B2BListing | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("b2b");
  if (!/^HT-B2B-[0-9A-F]{12}$/.test(reference)) return null;
  return prisma.b2BProduct.findFirst({ where: { reference, status: "PUBLISHED" }, select: LISTING });
}
