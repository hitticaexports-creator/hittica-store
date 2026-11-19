import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

export interface ShowcaseProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  color: string | null;
  price: number;
  image: string;
}

function firstImage(images: unknown): string {
  return Array.isArray(images) && typeof images[0] === "string"
    ? images[0]
    : "/images/products/placeholder.svg";
}

/** Featured products for the hero / editorial sections. */
export async function getFeaturedProducts(limit = 3): Promise<ShowcaseProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  const rows = await prisma.product.findMany({
    where: { featured: true, isActive: true },
    orderBy: { price: "desc" },
    take: limit,
  });

  return rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    color: p.color,
    price: p.price,
    image: firstImage(p.images),
  }));
}

