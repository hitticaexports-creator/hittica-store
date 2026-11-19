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
import { catalog, type CatalogColor, type CatalogProduct } from "./catalog";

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

const PALETTE: CatalogColor[] = ["Cognac", "Obsidian Black", "Espresso", "Tan"];
const COLOR_CODE: Record<CatalogColor, string> = {
  Cognac: "COG",
  "Obsidian Black": "OBS",
  Espresso: "ESP",
  Tan: "TAN",
};

/** Deterministic PRNG so re-seeding yields identical stock numbers. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Primary color first, then 1–2 alternates from the house palette. */
function colorsFor(p: CatalogProduct, index: number): CatalogColor[] {
  const rest = PALETTE.filter((c) => c !== p.color);
  return [p.color, ...rest.slice(index % 3, (index % 3) + (index % 2 === 0 ? 2 : 1))];
}

function variantsFor(p: CatalogProduct, index: number) {
  const rand = mulberry32(index + 101);
  const combos = colorsFor(p, index).flatMap((color) =>
    p.sizes.map((size) => ({ color, size })),
  );
  return combos.map(({ color, size }) => {
    // ~12% sold out, otherwise 1..ceil(stock / combos * 2)
    const soldOut = rand() < 0.12;
    const cap = Math.max(2, Math.ceil((p.stock / combos.length) * 2));
    return {
      sku: `${p.sku}-${COLOR_CODE[color]}-${size.replace(/s+/g, "").toUpperCase()}`,
      color,
      size,
      stock: soldOut ? 0 : 1 + Math.floor(rand() * cap),
    };
  });
}

async function seedProducts() {
  for (const [index, p] of catalog.entries()) {
    const variants = variantsFor(p, index);
    const data = {
      name: p.name,
      description: p.description,
      category: p.category,
      price: p.price,
      compareAt: p.compareAt ?? null,
      currency: "USD",
      sku: p.sku,
      stock: variants.reduce((n, v) => n + v.stock, 0),
      images: [imageFor(p.slug)],
      material: p.material,
      color: p.color,
      sizes: p.sizes,
      featured: p.featured ?? false,
      isActive: true,
    };
    // Keep photos uploaded through the admin (/uploads/…) when re-seeding.
    const existing = await prisma.product.findUnique({ where: { slug: p.slug }, select: { images: true } });
    const existingImages = Array.isArray(existing?.images) ? (existing.images as string[]) : [];
    const keepUploads = existingImages.some((src) => typeof src === "string" && src.startsWith("/uploads/"));
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      create: { slug: p.slug, ...data },
      update: keepUploads ? { ...data, images: existingImages } : data,
    });
    for (const v of variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        create: { ...v, productId: product.id },
        update: { ...v, productId: product.id },
      });
    }
    await prisma.productVariant.deleteMany({
      where: { productId: product.id, sku: { notIn: variants.map((v) => v.sku) } },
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

/** Demo customer with order history + verified reviews, for the account portal. */
async function seedDemoCustomer() {
  const email = (process.env.SEED_CUSTOMER_EMAIL ?? "customer@hittica.com").toLowerCase();
  const password = process.env.SEED_CUSTOMER_PASSWORD ?? "Customer@123";
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    // Demo account is pre-verified so its documented password login works.
    create: { email, name: "Jordan Reyes", role: "CUSTOMER", passwordHash, emailVerified: new Date() },
    update: { passwordHash, emailVerified: new Date() },
  });

  const address = {
    name: "Jordan Reyes",
    line1: "214 Canyon Road",
    line2: "Studio 3",
    city: "Santa Fe",
    state: "NM",
    postalCode: "87501",
    country: "US",
  };
  if ((await prisma.address.count({ where: { userId: user.id } })) === 0) {
    await prisma.address.create({
      data: { ...address, userId: user.id, label: "Studio", isDefault: true },
    });
  }

  const orders = [
    {
      orderNumber: "HT-100231",
      status: "DELIVERED" as const,
      daysAgo: 34,
      items: [
        { slug: "the-ranchero-belt", size: "34", qty: 1 },
        { slug: "atelier-bifold", size: "One Size", qty: 1 },
      ],
      trackingNumber: "1Z999AA10123456784",
    },
    {
      orderNumber: "HT-100244",
      status: "SHIPPED" as const,
      daysAgo: 3,
      items: [{ slug: "desert-fisherman", size: "10", qty: 1 }],
      trackingNumber: "1Z999AA10198765432",
    },
  ];

  for (const o of orders) {
    if (await prisma.order.findUnique({ where: { orderNumber: o.orderNumber } })) continue;
    const lines = [];
    for (const it of o.items) {
      const product = await prisma.product.findUniqueOrThrow({
        where: { slug: it.slug },
        include: { variants: true },
      });
      const variant =
        product.variants.find((v) => v.color === product.color && v.size === it.size) ??
        product.variants[0];
      lines.push({
        productId: product.id,
        variantId: variant?.id,
        name: product.name,
        image: (product.images as string[])[0],
        size: variant?.size,
        color: variant?.color,
        unitPrice: product.price,
        quantity: it.qty,
      });
    }
    const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const created = new Date(Date.now() - o.daysAgo * 86_400_000);
    await prisma.order.create({
      data: {
        orderNumber: o.orderNumber,
        status: o.status,
        userId: user.id,
        email,
        subtotal,
        shipping: 0,
        tax: 0,
        total: subtotal,
        paymentProvider: "STRIPE",
        paymentStatus: "PAID",
        shippingAddress: address,
        trackingNumber: o.trackingNumber,
        createdAt: created,
        items: { create: lines },
      },
    });
  }

  const reviews = [
    {
      slug: "the-ranchero-belt",
      rating: 5,
      title: "Better every week",
      body: "Stiff for the first few days, then it settled into my waist perfectly. The edges are immaculate and the brass is already picking up a nice patina.",
    },
    {
      slug: "atelier-bifold",
      rating: 4,
      title: "Slim and beautifully made",
      body: "Holds everything I need without a bulge. Took a point off only because the tan shows marks early — though I'm starting to like that.",
    },
  ];
  for (const r of reviews) {
    const product = await prisma.product.findUniqueOrThrow({ where: { slug: r.slug } });
    await prisma.review.upsert({
      where: { productId_userId: { productId: product.id, userId: user.id } },
      create: {
        productId: product.id,
        userId: user.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        isVerifiedBuyer: true,
        isApproved: true,
      },
      update: {},
    });
  }
  console.log(`✓ demo customer ${email} (2 orders, 2 reviews)`);
}

/** House exchange rates (units per 1 USD). Existing values are kept so admin edits survive re-seeding. */
async function seedSettings() {
  await prisma.storeSetting.upsert({
    where: { key: "currency.rates" },
    update: {},
    create: {
      key: "currency.rates",
      group: "currency",
      value: { USD: 1, EUR: 0.92, GBP: 0.79, CAD: 1.37, AUD: 1.52 },
    },
  });
  await prisma.storeSetting.upsert({
    where: { key: "announcement.bar" },
    update: {},
    create: {
      key: "announcement.bar",
      group: "marketing",
      value: {
        enabled: true,
        text: "Complimentary standard shipping on orders over $250 · Hand-finished in small batches",
        href: "/shop",
      },
    },
  });
  await prisma.storeSetting.upsert({
    where: { key: "shipping.freeThreshold" },
    update: {},
    create: { key: "shipping.freeThreshold", group: "shipping", value: 25000 },
  });
  console.log("✓ store settings (currency.rates, announcement.bar, shipping.freeThreshold)");
}

const DEMO_NAMES = [
  ["Amelia Hart", "London", "GB", "GBP"],
  ["Lucas Moreau", "Paris", "FR", "EUR"],
  ["Noah Bennett", "Austin", "US", "USD"],
  ["Chloé Martin", "Lyon", "FR", "EUR"],
  ["Oliver Grant", "Toronto", "CA", "CAD"],
  ["Isla Thompson", "Melbourne", "AU", "AUD"],
  ["Mason Cole", "Denver", "US", "USD"],
  ["Sofia Rossi", "Milan", "IT", "EUR"],
  ["Ethan Brooks", "Nashville", "US", "USD"],
  ["Harper Lewis", "Vancouver", "CA", "CAD"],
  ["Jack Wilson", "Sydney", "AU", "AUD"],
  ["Ava Collins", "Manchester", "GB", "GBP"],
] as const;

/**
 * ~60 deterministic guest orders over the last 120 days (mixed currencies and
 * statuses) + a few support tickets, so the admin dashboard has history.
 * Idempotent: orders are keyed by "HT-D…" numbers, tickets by subject.
 */
async function seedDemoActivity() {
  const rand = mulberry32(4242);
  const rates = { USD: 1, EUR: 0.92, GBP: 0.79, CAD: 1.37, AUD: 1.52 } as const;
  const products = await prisma.product.findMany({ include: { variants: true }, orderBy: { sku: "asc" } });
  if (!products.length) return;
  let created = 0;

  for (let i = 0; i < 60; i++) {
    const orderNumber = `HT-D${String(1001 + i)}`;
    const daysAgo = Math.floor(Math.pow(rand(), 1.35) * 120);
    const [name, city, country, currency] = DEMO_NAMES[Math.floor(rand() * DEMO_NAMES.length)];
    const rate = rates[currency];
    const lineCount = rand() < 0.7 ? 1 : 2;
    const lines = [];
    for (let l = 0; l < lineCount; l++) {
      const product = products[Math.floor(rand() * products.length)];
      const variant = product.variants[Math.floor(rand() * product.variants.length)];
      lines.push({
        productId: product.id,
        variantId: variant?.id,
        name: product.name,
        image: (product.images as string[])[0],
        size: variant?.size,
        color: variant?.color,
        unitPrice: Math.round(product.price * rate),
        quantity: rand() < 0.88 ? 1 : 2,
      });
    }
    if (await prisma.order.findUnique({ where: { orderNumber } })) continue;

    const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const shipping = subtotal >= Math.round(25000 * rate) ? 0 : Math.round(1500 * rate);
    const roll = rand();
    const status =
      daysAgo < 2 ? (roll < 0.5 ? "PAID" : "PROCESSING")
      : daysAgo < 6 ? (roll < 0.6 ? "SHIPPED" : "PROCESSING")
      : roll < 0.06 ? "CANCELLED"
      : roll < 0.1 ? "REFUNDED"
      : "DELIVERED";
    const createdAt = new Date(Date.now() - daysAgo * 86_400_000 - Math.floor(rand() * 86_400_000));
    await prisma.order.create({
      data: {
        orderNumber,
        status,
        email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
        subtotal,
        shipping,
        tax: 0,
        total: subtotal + shipping,
        currency,
        exchangeRate: rate,
        shippingMethod: "STANDARD",
        paymentProvider: rand() < 0.7 ? "STRIPE" : "PAYPAL",
        paymentStatus: status === "REFUNDED" ? "REFUNDED" : status === "CANCELLED" ? "FAILED" : "PAID",
        shippingAddress: { name, line1: `${10 + Math.floor(rand() * 180)} Market Street`, city, postalCode: "00000", country },
        trackingNumber: status === "SHIPPED" || status === "DELIVERED" ? `1Z${String(Math.floor(rand() * 1e12)).padStart(12, "0")}` : null,
        createdAt,
        updatedAt: createdAt,
        items: { create: lines },
      },
    });
    created++;
  }

  const tickets = [
    { subject: "Belt sizing between 34 and 36", message: "I usually wear a 34 in jeans but a 36 in suit trousers. Which Ranchero size should I order for everyday wear?", status: "OPEN", priority: "MEDIUM", name: "Noah Bennett" },
    { subject: "Customs charges on my order", message: "My parcel to Melbourne is held at customs asking for duties — I thought duties were included?", status: "IN_PROGRESS", priority: "HIGH", name: "Isla Thompson" },
    { subject: "Repair for a worn wallet edge", message: "My bifold is three years old and the edge paint is lifting on one side. Do you offer refinishing?", status: "OPEN", priority: "LOW", name: "Amelia Hart" },
    { subject: "Wrong colour received", message: "I ordered the Espresso tote but received Cognac. Happy to exchange — what are the next steps?", status: "RESOLVED", priority: "URGENT", name: "Lucas Moreau" },
  ] as const;
  for (const t of tickets) {
    if (await prisma.supportTicket.findFirst({ where: { subject: t.subject } })) continue;
    await prisma.supportTicket.create({
      data: {
        ...t,
        email: `${t.name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
        resolvedAt: t.status === "RESOLVED" ? new Date() : null,
      },
    });
  }
  console.log(`✓ demo activity (${created} new orders, ${tickets.length} tickets)`);
}

async function main() {
  await seedSettings();
  await seedProducts();
  await seedCoupons();
  await seedAdmin();
  await seedDemoCustomer();
  await seedDemoActivity();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
