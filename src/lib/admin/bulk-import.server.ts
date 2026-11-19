import "server-only";
import ExcelJS from "exceljs";
import { deleteUploads, downloadImage, saveImage } from "@/lib/admin/images.server";
import { slugify } from "@/lib/admin/products.server";
import { CATEGORIES } from "@/lib/categories";
import { prisma } from "@/lib/prisma";
import type { ProductCategory } from "@/generated/prisma/enums";

/*
 * Bulk product import from the Hittica .xlsx template:
 * sheet "Products_Upload", title on row 1, headers on row 2, data from row 3.
 * SKU (HT-{CAT3}-{COL3}-{SEQ3}) and URL slug are generated; images are
 * downloaded into public/uploads. Each row succeeds or fails on its own.
 */

export const SHEET_NAME = "Products_Upload";
export const HEADER_ROW = 2;
export const MAX_ROWS = 500;

export const COLUMNS = [
  { key: "name", header: "Product_Name*", required: true },
  { key: "category", header: "Category*", required: true },
  { key: "price", header: "Price_USD*", required: true },
  { key: "compareAt", header: "Compare_At_Price_USD", required: false },
  { key: "stock", header: "Stock_Qty*", required: true },
  { key: "color", header: "Color*", required: true },
  { key: "sizes", header: "Sizes", required: false },
  { key: "material", header: "Material", required: false },
  { key: "shortDescription", header: "Short_Description*", required: true },
  { key: "fullDescription", header: "Full_Description", required: false },
  { key: "mainImage", header: "Main_Image_URL*", required: true },
  { key: "gallery", header: "Gallery_Image_URLs", required: false },
  { key: "featured", header: "Featured", required: false },
  { key: "heroFeatured", header: "Hero_Featured", required: false },
  { key: "status", header: "Status*", required: true },
] as const;

type ColumnKey = (typeof COLUMNS)[number]["key"];

export const CATEGORY_CODE: Record<ProductCategory, string> = {
  BELTS: "BLT",
  WALLETS: "WLT",
  BAGS: "BAG",
  JACKETS: "JKT",
  SHOES: "SHO",
  SANDALS: "SND",
};

export interface ImportRow {
  /** Spreadsheet row number (as shown in Excel) */
  row: number;
  name: string;
  category: ProductCategory;
  price: number;
  compareAt: number | null;
  stock: number;
  color: string;
  sizes: string[];
  material: string | null;
  description: string;
  mainImage: string;
  gallery: string[];
  featured: boolean;
  heroFeatured: boolean;
  isActive: boolean;
}

export type RowIssue = { row: number; name: string; reason: string };

export interface ParsedSheet {
  rows: ImportRow[];
  invalid: RowIssue[];
  /** Rows whose product name already exists (case-insensitive) — not imported again */
  duplicates: RowIssue[];
}

/* ───────────────────────── Parsing ───────────────────────── */

/** Plain text of any cell value: strings, numbers, booleans, hyperlinks, rich text, formulas. */
function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value as unknown;
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as { hyperlink?: string; text?: unknown; richText?: { text: string }[]; result?: unknown };
    if (typeof o.hyperlink === "string" && /^https?:/i.test(o.hyperlink)) return o.hyperlink.trim();
    if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("").trim();
    if (typeof o.text === "string") return o.text.trim();
    if (o.text && typeof o.text === "object" && Array.isArray((o.text as { richText?: { text: string }[] }).richText))
      return (o.text as { richText: { text: string }[] }).richText.map((r) => r.text).join("").trim();
    if (o.result !== undefined && o.result !== null) return String(o.result).trim();
  }
  return (cell.text ?? "").trim();
}

const money = (s: string): number | null => {
  if (!s) return null;
  const n = Number(s.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

const bool = (s: string) => /^(true|yes|1|y)$/i.test(s.trim());
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

/**
 * Split a cell holding several links. Image CDN URLs can contain commas
 * (e.g. "fit=fit,1"), so split only where a new http(s):// link begins.
 */
const urlList = (s: string) =>
  s
    .split(/[\s,;]+(?=https?:\/\/)/i)
    .map((x) => x.trim().replace(/[,;\s]+$/, ""))
    .filter(Boolean);

/** Columns that hold product content; rows with only pre-filled defaults (Status/Featured) count as blank. */
const CONTENT_KEYS: ColumnKey[] = ["name", "category", "price", "compareAt", "stock", "color", "sizes", "material", "shortDescription", "fullDescription", "mainImage", "gallery"];

function validateRow(row: number, raw: Record<ColumnKey, string>): { ok: true; data: ImportRow } | { ok: false; reason: string } {
  const missing = COLUMNS.filter((c) => c.required && !raw[c.key]).map((c) => c.header);
  if (missing.length) return { ok: false, reason: `Missing ${missing.join(", ")}` };

  const name = raw.name.replace(/\s+/g, " ").slice(0, 120);
  if (name.length < 2) return { ok: false, reason: "Product_Name is too short" };

  const category = CATEGORIES.find((c) => c.label.toLowerCase() === raw.category.toLowerCase() || c.key === raw.category.toUpperCase())?.key as
    | ProductCategory
    | undefined;
  if (!category) return { ok: false, reason: `Category "${raw.category}" must be one of ${CATEGORIES.map((c) => c.label).join(", ")}` };

  const price = money(raw.price);
  if (!price || price < 100) return { ok: false, reason: `Price_USD "${raw.price}" must be at least 1.00` };
  const compareAt = money(raw.compareAt);
  if (raw.compareAt && compareAt === null) return { ok: false, reason: `Compare_At_Price_USD "${raw.compareAt}" is not a price` };
  if (compareAt !== null && compareAt <= price) return { ok: false, reason: "Compare_At_Price_USD must be higher than Price_USD" };

  const stockN = Number(raw.stock.replace(/[^0-9.-]/g, ""));
  if (!Number.isInteger(stockN) || stockN < 0 || stockN > 100000) return { ok: false, reason: `Stock_Qty "${raw.stock}" must be a whole number ≥ 0` };

  const color = raw.color.replace(/\s+/g, " ").slice(0, 40);
  if (!/[A-Za-z]/.test(color)) return { ok: false, reason: "Color must contain letters" };

  const sizes = [...new Set(list(raw.sizes).map((s) => s.slice(0, 20)))];
  if (!sizes.length) sizes.push("One Size");
  if (sizes.length > 30) return { ok: false, reason: "Too many sizes (max 30)" };

  const short = raw.shortDescription.trim();
  const full = raw.fullDescription.trim();
  // The template's full description often repeats the short one; don't print it twice.
  const description = (full ? (full.includes(short) ? full : `${short}\n\n${full}`) : short).slice(0, 4000);
  if (description.length < 10) return { ok: false, reason: "Short_Description is too short (10+ characters)" };

  const urls = [raw.mainImage.trim(), ...urlList(raw.gallery)];
  const bad = urls.find((u) => !/^https:\/\/\S+$/i.test(u));
  if (bad) return { ok: false, reason: `Image link must start with https:// — "${bad.slice(0, 60)}"` };
  if (urls.length > 12) return { ok: false, reason: "Too many images (main + 11 gallery max)" };

  const status = raw.status.toUpperCase();
  if (status !== "ACTIVE" && status !== "DRAFT") return { ok: false, reason: `Status "${raw.status}" must be ACTIVE or DRAFT` };

  return {
    ok: true,
    data: {
      row,
      name,
      category,
      price,
      compareAt,
      stock: stockN,
      color,
      sizes,
      material: raw.material.slice(0, 120) || null,
      description,
      mainImage: urls[0],
      gallery: [...new Set(urls.slice(1))].filter((u) => u !== urls[0]),
      featured: bool(raw.featured),
      heroFeatured: bool(raw.heroFeatured),
      isActive: status === "ACTIVE",
    },
  };
}

/** Read and validate the workbook. Throws a user-facing Error for structural problems. */
export async function parseWorkbook(file: ArrayBuffer): Promise<ParsedSheet> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file);
  } catch {
    throw new Error("That file couldn't be read as an .xlsx workbook.");
  }
  const ws = wb.getWorksheet(SHEET_NAME);
  if (!ws) throw new Error(`Sheet "${SHEET_NAME}" not found — use the Hittica template.`);

  const headerRow = ws.getRow(HEADER_ROW);
  const colIndex = new Map<string, number>();
  headerRow.eachCell((cell, col) => colIndex.set(cellText(cell).toLowerCase(), col));
  const missingHeaders = COLUMNS.filter((c) => !colIndex.has(c.header.toLowerCase())).map((c) => c.header);
  if (missingHeaders.length) throw new Error(`Row ${HEADER_ROW} is missing column(s): ${missingHeaders.join(", ")}`);

  const rows: ImportRow[] = [];
  const invalid: RowIssue[] = [];
  let seen = 0;
  for (let r = HEADER_ROW + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const raw = Object.fromEntries(COLUMNS.map((c) => [c.key, cellText(row.getCell(colIndex.get(c.header.toLowerCase())!))])) as Record<ColumnKey, string>;
    if (CONTENT_KEYS.every((k) => !raw[k])) continue; // blank, or only template defaults
    if (++seen > MAX_ROWS) throw new Error(`Too many rows — import at most ${MAX_ROWS} products per file.`);
    const v = validateRow(r, raw);
    if (v.ok) rows.push(v.data);
    else invalid.push({ row: r, name: raw.name || "(no name)", reason: v.reason });
  }

  // Same name twice in the file, or already in the catalog → skip (safe to re-upload a sheet).
  const existing = await prisma.product.findMany({ select: { name: true, slug: true } });
  const taken = new Map(existing.map((p) => [p.name.toLowerCase(), p.slug]));
  const unique: ImportRow[] = [];
  const duplicates: RowIssue[] = [];
  for (const r of rows) {
    const key = r.name.toLowerCase();
    const slug = taken.get(key);
    if (slug !== undefined) {
      duplicates.push({ row: r.row, name: r.name, reason: slug ? `Already in the catalog (/product/${slug})` : "Duplicate of an earlier row in this file" });
      continue;
    }
    taken.set(key, "");
    unique.push(r);
  }
  return { rows: unique, invalid, duplicates };
}

/* ───────────────────────── SKU & slug ───────────────────────── */

/** First three letters of the first word (A–Z), padded with X: "Bleu Marine / Terre" → "BLE". */
export function colorCode(color: string) {
  const letters = (color.split(/[\s/,-]+/).find((w) => /[A-Za-z]/.test(w)) ?? "").replace(/[^A-Za-z]/g, "").toUpperCase();
  return (letters + "XXX").slice(0, 3);
}

/** Allocates SKUs and slugs unique against the database and within this import. */
export async function createAllocator() {
  const [products, variants] = await Promise.all([
    prisma.product.findMany({ select: { sku: true, slug: true } }),
    prisma.productVariant.findMany({ select: { sku: true } }),
  ]);
  const skus = new Set([...products.map((p) => p.sku), ...variants.map((v) => v.sku)]);
  const slugs = new Set(products.map((p) => p.slug));

  return {
    sku(category: ProductCategory, color: string) {
      const prefix = `HT-${CATEGORY_CODE[category]}-${colorCode(color)}-`;
      let max = 0;
      for (const s of skus) {
        if (!s.startsWith(prefix)) continue;
        const n = Number(s.slice(prefix.length).split("-")[0]);
        if (Number.isInteger(n) && n > max) max = n;
      }
      const sku = `${prefix}${String(max + 1).padStart(3, "0")}`;
      skus.add(sku);
      return sku;
    },
    slug(name: string) {
      const base = slugify(name) || "product";
      let slug = base;
      for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
      slugs.add(slug);
      return slug;
    },
    variantSku(productSku: string, size: string) {
      const code = size.replace(/\s+/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "") || "OS";
      let sku = `${productSku}-${code === "ONESIZE" ? "OS" : code}`;
      for (let i = 2; skus.has(sku); i++) sku = `${productSku}-${code}${i}`;
      skus.add(sku);
      return sku;
    },
  };
}

/** Split total stock across sizes as evenly as possible (remainder to the first sizes). */
export function splitStock(total: number, n: number) {
  return Array.from({ length: n }, (_, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));
}

/* ───────────────────────── Import ───────────────────────── */

export type RowResult =
  | { row: number; name: string; status: "created"; slug: string; sku: string; isActive: boolean; images: number }
  | { row: number; name: string; status: "failed"; reason: string };

/** Download images, then create the product + variants. Cleans up its files if anything fails. */
export async function importRow(r: ImportRow, alloc: Awaited<ReturnType<typeof createAllocator>>): Promise<RowResult> {
  const saved: string[] = [];
  try {
    const urls = [r.mainImage, ...r.gallery];
    for (const [i, url] of urls.entries()) {
      try {
        const { buf, ext } = await downloadImage(url);
        saved.push(await saveImage(buf, ext, r.name));
      } catch (err) {
        throw new Error(`${i === 0 ? "Main image" : `Gallery image ${i}`} — ${(err as Error).message} (${url.slice(0, 80)})`);
      }
    }

    const sku = alloc.sku(r.category, r.color);
    const slug = alloc.slug(r.name);
    const stocks = splitStock(r.stock, r.sizes.length);
    const variants = r.sizes.map((size, i) => ({ color: r.color, size, sku: alloc.variantSku(sku, size), stock: stocks[i] }));

    await prisma.product.create({
      data: {
        name: r.name,
        slug,
        sku,
        description: r.description,
        category: r.category,
        price: r.price,
        compareAt: r.compareAt,
        currency: "USD",
        material: r.material,
        images: saved,
        color: r.color,
        sizes: r.sizes,
        stock: r.stock,
        featured: r.featured,
        heroFeatured: r.heroFeatured,
        isActive: r.isActive,
        variants: { create: variants },
      },
    });
    return { row: r.row, name: r.name, status: "created", slug, sku, isActive: r.isActive, images: saved.length };
  } catch (err) {
    await deleteUploads(saved);
    const reason = err instanceof Error ? err.message : "Unexpected error";
    return { row: r.row, name: r.name, status: "failed", reason: reason.includes("Unique constraint") ? "SKU or slug collision — try again" : reason };
  }
}
