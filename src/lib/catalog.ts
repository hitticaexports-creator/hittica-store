import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CATEGORIES } from "@/lib/categories";
import { cleanSwatches } from "@/lib/swatch";
import type {
  CategorySummary,
  ProductCardData,
  ProductDetailData,
  ReviewData,
} from "@/lib/types";

const asStrings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

function colorImagesFor(value: unknown, colors: string[], images: string[]) {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};
  const grouped = value as Record<string, unknown>;
  const allowed = new Set(images);
  return Object.fromEntries(colors.flatMap((color) => {
    const gallery = asStrings(grouped[color]).filter((image) => allowed.has(image));
    return gallery.length ? [[color, gallery] as const] : [];
  }));
}

type Row = Awaited<ReturnType<typeof queryProducts>>[number];

function queryProducts(where: object = {}) {
  return prisma.product.findMany({
    where: { isActive: true, ...where },
    include: {
      variants: { orderBy: [{ color: "asc" }] },
      reviews: { where: { isApproved: true }, select: { rating: true } },
      _count: { select: { orderItems: true } },
    },
  });
}

function toCard(p: Row): ProductCardData {
  const variantColors = [...new Set(p.variants.map((v) => v.color))];
  const colors = p.color
    ? [p.color, ...variantColors.filter((c) => c !== p.color)]
    : variantColors;
  const ratings = p.reviews.map((r) => r.rating);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    price: p.price,
    compareAt: p.compareAt,
    images: asStrings(p.images),
    coverImage: p.coverImage,
    colorSwatches: cleanSwatches(p.colorSwatches, colors),
    colors,
    sizes: asStrings(p.sizes),
    material: p.material,
    featured: p.featured,
    heroFeatured: p.heroFeatured,
    stock: p.stock,
    rating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
    reviewCount: ratings.length,
    salesCount: p._count.orderItems,
    createdAt: p.createdAt.toISOString(),
    description: p.description,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      color: v.color,
      size: v.size,
      stock: v.stock,
    })),
  };
}

/** Every active product as a lightweight card (cached; filtered client-side). */
export async function getAllProducts(): Promise<ProductCardData[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  const rows = await queryProducts();
  return rows.map(toCard).sort((a, b) => Number(b.featured) - Number(a.featured));
}

export async function getBestSellers(limit = 8): Promise<ProductCardData[]> {
  const all = await getAllProducts();
  return [...all]
    .sort(
      (a, b) =>
        b.salesCount - a.salesCount ||
        Number(b.featured) - Number(a.featured) ||
        b.price - a.price,
    )
    .slice(0, limit);
}

export async function getCategorySummaries(): Promise<CategorySummary[]> {
  const all = await getAllProducts();
  return CATEGORIES.map((c) => {
    const items = all.filter((p) => p.category === c.key);
    const cover = items.find((p) => p.featured) ?? items[0];
    return {
      key: c.key,
      slug: c.slug,
      label: c.long,
      count: items.length,
      image: cover?.images[0] ?? "",
    };
  });
}

export async function getProductSlugs(): Promise<string[]> {
  const all = await getAllProducts();
  return all.map((p) => p.slug);
}

export async function getProductBySlug(slug: string): Promise<ProductDetailData | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product:${slug}`);
  const [p] = await queryProducts({ slug });
  if (!p) return null;
  const card = toCard(p);
  const colorImages = colorImagesFor(p.colorImages, card.colors, card.images);
  return { ...card, sku: p.sku, colorImages };
}

export async function getRelatedProducts(
  slug: string,
  category: string,
  limit = 4,
): Promise<ProductCardData[]> {
  const all = await getAllProducts();
  const same = all.filter((p) => p.category === category && p.slug !== slug);
  const others = all.filter((p) => p.category !== category && p.featured);
  return [...same, ...others].slice(0, limit);
}

export async function getProductReviews(productId: string): Promise<ReviewData[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`reviews:${productId}`);
  const rows = await prisma.review.findMany({
    where: { productId, isApproved: true },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    author: r.user.name ?? "Hittica client",
    isVerifiedBuyer: r.isVerifiedBuyer,
    createdAt: r.createdAt.toISOString(),
  }));
}
