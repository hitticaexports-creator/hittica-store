/**
 * Local-only fixtures for Hittica Partners. Everything is identifiable: listings are titled
 * "[FIXTURE] …" with importId "fixture-partners-*", submissions have isTest = true.
 * Never run against production. Usage: npx tsx scripts/partners-fixtures.ts
 */
import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed fixtures in production.");
const url = process.env.DATABASE_URL ?? "file:./dev.db";
if (!url.startsWith("file:./")) throw new Error(`Refusing to seed a non-local database (${url}).`);
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

const ref = (n: number) => `HT-B2B-${(0xf1000 + n).toString(16).toUpperCase().padStart(12, "0")}`;
const FIX = [
  { n: 1, category: "equestrian", sub: "bridles-headgear", title: "[FIXTURE] Leather Bridle, Full Cheek", summary: "Fixture listing for local preview. Not a real product." },
  { n: 2, category: "equestrian", sub: "saddle-pads", title: "[FIXTURE] Wool-Felt Saddle Pad", summary: "Fixture listing for local preview. Not a real product." },
  { n: 3, category: "pet-products", sub: "dog-collars", title: "[FIXTURE] Stitched Leather Dog Collar", summary: "Fixture listing for local preview. Not a real product." },
  { n: 4, category: "pet-products", sub: "dog-leads", title: "[FIXTURE] Braided Leather Dog Lead", summary: "Fixture listing for local preview. Not a real product." },
];

async function main() {
  for (const f of FIX) {
    const reference = ref(f.n);
    await prisma.b2BProduct.upsert({
      where: { importId: `fixture-partners-${f.n}` },
      update: {},
      create: {
        importId: `fixture-partners-${f.n}`, reference, slug: `fixture-${f.category}-${f.n}`, category: f.category, subcategory: f.sub,
        title: f.title, summary: f.summary, description: f.summary,
        highlights: ["Fixture highlight (placeholder)"], customization: ["Fixture customisation (placeholder)"],
        specifications: [{ label: "Material", value: "Placeholder: leather" }, { label: "Status", value: "Local fixture, not for sale" }],
        image: "/images/partners/fixture.svg", status: "PUBLISHED", publishedAt: new Date(),
      },
    });
  }
  console.log(`Fixtures ready: ${FIX.length} B2B listings.`);
}
main().finally(() => prisma.$disconnect());
