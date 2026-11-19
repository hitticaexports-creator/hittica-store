/**
 * Hittica seed — products, coupons, default admin.
 * Run: npx prisma db seed   (idempotent: upserts by unique keys)
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { catalog } from "./catalog";

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? "file:./dev.db",
  }),
});

const PRODUCT_IMG_DIR = path.join(process.cwd(), "public", "images", "products");

/** Prefer a downloaded photo (.jpg); fall back to the generated SVG placeholder. */
function imageFor(slug: string): string {
  for (const ext of ["jpg", "jpeg", "webp", "svg"]) {
    if (existsSync(path.join(PRODUCT_IMG_DIR, `${slug}.${ext}`))) {
      return `/images/products/${slug}.${ext}`;
    }
  }
  throw new Error(
    `Missing image for "${slug}". Run: npx tsx scripts/generate-placeholders.ts`,
  );
}

async function seedProducts() {
  for (const p of catalog) {
    const data = {
      name: p.name,
      description: p.description,
      category: p.category,
      price: p.price,
      compareAt: p.compareAt ?? null,
      currency: "USD",
      sku: p.sku,
      stock: p.stock,
      images: [imageFor(p.slug)],
      material: p.material,
      color: p.color,
      sizes: p.sizes,
      featured: p.featured ?? false,
      isActive: true,
    };
    await prisma.product.upsert({
      where: { slug: p.slug },
      create: { slug: p.slug, ...data },
      update: data,
    });
  }
  console.log(`✓ ${catalog.length} products`);
}

async function seedCoupons() {
  const coupons = [
    {
      code: "HITTICA10",
      description: "10% off your order",
      discountType: "PERCENTAGE" as const,
      value: 10,
    },
    {
      code: "WELCOME20",
      description: "$20 off your first order",
      discountType: "FIXED" as const,
      value: 2000,
    },
  ];
  for (const c of coupons) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      create: { ...c, isActive: true },
      update: { ...c, isActive: true },
    });
  }
  console.log(`✓ ${coupons.length} coupons`);
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@hittica.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123";
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    create: { email, name: "Hittica Admin", role: "ADMIN", passwordHash },
    update: { role: "ADMIN", passwordHash },
  });
  console.log(`✓ admin user ${email}`);
}

async function main() {
  await seedProducts();
  await seedCoupons();
  await seedAdmin();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
