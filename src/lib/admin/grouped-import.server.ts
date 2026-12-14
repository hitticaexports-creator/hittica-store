import "server-only";
import { colorCode, createAllocator, splitStock, type RowIssue, type RowResult } from "@/lib/admin/bulk-import.server";
import { deleteUploads, saveImage, sniffImage } from "@/lib/admin/images.server";
import { CATEGORIES } from "@/lib/categories";
import { prisma } from "@/lib/prisma";
import { normalizeHex } from "@/lib/swatch";
import type { ProductCategory } from "@/generated/prisma/enums";

export const MAX_GROUPED_BYTES = 20 * 1024 * 1024;
const MAX_PRODUCTS = 10;
const MAX_COLORS = 20;
const MAX_PHOTOS = 12;
const MAX_ARCHIVE_ENTRIES = 1 + MAX_PRODUCTS * (1 + MAX_COLORS * MAX_PHOTOS);

/** v2 exports store exact stock per size; v1 stores a color total that is split across sizes. */
type ImportColor = { name: string; sizes: string[]; stock: number; perSize: number[] | null; photos: string[]; swatch: string | null };

/** Catalog Covers and gallery photos from v2 exports are exactly this size. */
export const EXPORT_W = 640;
export const EXPORT_H = 850;

/** Width/height from a baseline or progressive JPEG's SOF marker; null if unreadable. */
export function jpegSize(buf: Buffer): { w: number; h: number } | null {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}
type GroupedProduct = {
  row: number;
  importId: string;
  name: string;
  category: ProductCategory;
  price: number;
  compareAt: number | null;
  description: string;
  material: string | null;
  colors: ImportColor[];
  /** ZIP path of the approved Catalog Cover (v2) */
  cover: string | null;
};

/** The preparation tool writes uncompressed entries with a size in each local ZIP header. */
function readArchive(file: ArrayBuffer) {
  const bytes = Buffer.from(file);
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 4 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    if (offset + 30 > bytes.length) throw new Error("The ZIP contains a truncated file header.");
    const flags = bytes.readUInt16LE(offset + 6);
    const compression = bytes.readUInt16LE(offset + 8);
    const size = bytes.readUInt32LE(offset + 18);
    const plainSize = bytes.readUInt32LE(offset + 22);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength + bytes.readUInt16LE(offset + 28);
    if (flags || compression || size !== plainSize || start + size > bytes.length || files.size >= MAX_ARCHIVE_ENTRIES) {
      throw new Error("Use the original ZIP exported by Hittica Listing Preparation.");
    }
    const name = bytes.toString("utf8", offset + 30, offset + 30 + nameLength);
    if (name === "b2b.json") {
      throw new Error("This is a B2B catalogue ZIP. Import it from Admin → B2B Catalogue, not the retail product upload.");
    }
    if (
      files.has(name) ||
      !(name === "products.json" || /^images\/p[1-9]\d*-(cover|color[1-9]\d*-(hero|photo[1-9]\d*))\.jpg$/.test(name))
    ) {
      throw new Error("The ZIP contains an unexpected or duplicate filename.");
    }
    files.set(name, bytes.subarray(start, start + size));
    offset = start + size;
  }
  if (offset + 4 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50 || !files.has("products.json")) {
    throw new Error("The grouped ZIP is missing its manifest or archive directory.");
  }
  return files;
}

function object(value: unknown): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a product or color record.");
}

function checkedText(value: unknown, max: number, field: string, minimum = 1) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < minimum || text.length > max) throw new Error(`${field} must be ${minimum}–${max} characters.`);
  if (/[<>@]|https?:|www\.|\b(?:[\w-]+\.)+(?:com|in|net|org|shop|store)\b/i.test(text)) {
    throw new Error(`${field} must be plain catalog text without URLs or contact details.`);
  }
  return text;
}

function integer(value: unknown, max: number, field: string, min = 0) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${field} is outside the supported range.`);
  }
  return value;
}

function exportImage(files: Map<string, Buffer>, path: unknown, label: string, version: number, taken: Set<string>) {
  if (typeof path !== "string" || taken.has(path)) throw new Error(`Invalid or shared photo for ${label}.`);
  const image = files.get(path);
  if (!image || image.length > 8 * 1024 * 1024 || sniffImage(image) !== "jpg") {
    throw new Error(`A JPEG photo for ${label} is missing, too large, or invalid.`);
  }
  if (version >= 2) {
    const size = jpegSize(image);
    if (!size || size.w !== EXPORT_W || size.h !== EXPORT_H) {
      throw new Error(`${label}: photos must be exactly ${EXPORT_W} × ${EXPORT_H} px${size ? ` (got ${size.w} × ${size.h})` : ""}.`);
    }
  }
  taken.add(path);
  return path;
}

function readProduct(value: unknown, row: number, files: Map<string, Buffer>, version: number): GroupedProduct {
  object(value);
  const name = checkedText(value.name, 120, "Product name", 2);
  if (value.currency !== "USD" || value.status !== "DRAFT" || value.brand !== "Hittica") {
    throw new Error("Grouped import accepts Hittica drafts priced in USD.");
  }
  if (typeof value.importId !== "string" || !/^[a-f0-9]{64}$/.test(value.importId)) {
    throw new Error("The product is missing its import ID.");
  }
  const category = CATEGORIES.find((entry) => entry.label === value.category)?.key;
  if (!category) throw new Error("Choose a Hittica category.");
  const price = integer(value.priceCents, 2_147_483_647, "Price", 100);
  const compareAt = value.compareAtPriceCents === null ? null :
    integer(value.compareAtPriceCents, 2_147_483_647, "Regular price", price + 1);
  const short = checkedText(value.shortDescription, 4000, "Short description", 10);
  const full = checkedText(value.fullDescription, 4000, "Full description", 0);
  const material = checkedText(value.material, 120, "Material", 0) || null;
  const description = (full ? (full.includes(short) ? full : `${short}\n\n${full}`) : short).slice(0, 4000);
  if (!Array.isArray(value.colors) || !value.colors.length || value.colors.length > MAX_COLORS) {
    throw new Error("The product needs one to twenty colors.");
  }
  const colorNames = new Set<string>();
  const photoNames = new Set<string>();
  const colors = value.colors.map((entry): ImportColor => {
    object(entry);
    const name = checkedText(entry.name, 40, "Color");
    const colorKey = name.toLowerCase();
    if (colorNames.has(colorKey)) throw new Error(`Repeated color ${name}.`);
    colorNames.add(colorKey);
    let sizes: string[];
    let perSize: number[] | null = null;
    let stock: number;
    if (version >= 2) {
      if (!Array.isArray(entry.variants) || !entry.variants.length || entry.variants.length > 30) throw new Error(`Invalid sizes for ${name}.`);
      const seenSizes = new Set<string>();
      sizes = [];
      perSize = [];
      for (const v of entry.variants) {
        object(v);
        const size = checkedText(v.size, 20, "Size");
        if (seenSizes.has(size.toLowerCase())) throw new Error(`${name} lists size ${size} twice.`);
        seenSizes.add(size.toLowerCase());
        sizes.push(size);
        perSize.push(integer(v.stockQty, 100_000, `Stock for ${name} ${size}`));
      }
      stock = perSize.reduce((n, q) => n + q, 0);
    } else {
      if (!Array.isArray(entry.sizes) || entry.sizes.length > 30) throw new Error(`Invalid sizes for ${name}.`);
      sizes = [...new Set(entry.sizes.map((size) => checkedText(size, 20, "Size")))];
      if (!sizes.length) sizes.push("One Size");
      stock = integer(entry.stockQty, 100_000, "Stock quantity");
    }
    let swatch: string | null = null;
    if (entry.swatch !== undefined && entry.swatch !== null) {
      swatch = normalizeHex(entry.swatch);
      if (!swatch) throw new Error(`${name} swatch must be a #RRGGBB color.`);
    }
    if (!Array.isArray(entry.gallery) || !entry.gallery.length || entry.gallery.length > MAX_PHOTOS) {
      throw new Error(`${name} needs one to ${MAX_PHOTOS} gallery photos.`);
    }
    const photos = entry.gallery.map((path) => exportImage(files, path, name, version, photoNames));
    return { name, sizes, stock, perSize, photos, swatch };
  });
  if (colors.reduce((count, color) => count + color.sizes.length, 0) > 200) {
    throw new Error("The product exceeds the 200 variant limit.");
  }
  const cover = version >= 2 && value.cover !== undefined && value.cover !== null ? exportImage(files, value.cover, "the Catalog Cover", version, photoNames) : null;
  return { row, importId: value.importId, name, category, price, compareAt, description, material, colors, cover };
}

export async function parseGroupedUpload(file: ArrayBuffer) {
  const files = readArchive(file);
  let manifest: unknown;
  try {
    manifest = JSON.parse(files.get("products.json")!.toString("utf8"));
  } catch {
    throw new Error("The grouped ZIP has an unreadable manifest.");
  }
  object(manifest);
  const version = manifest.version;
  if ((version !== 1 && version !== 2) || !Array.isArray(manifest.products) ||
    !manifest.products.length || manifest.products.length > MAX_PRODUCTS) {
    throw new Error(`Choose a supported grouped ZIP with 1 to ${MAX_PRODUCTS} products.`);
  }
  const rows: GroupedProduct[] = [];
  const invalid: RowIssue[] = [];
  const duplicates: RowIssue[] = [];
  const existing = await prisma.product.findMany({ select: { name: true, slug: true, groupedImportId: true } });
  const names = new Map(existing.map((p) => [p.name.toLowerCase(), p.slug]));
  const identities = new Set(existing.flatMap((p) => p.groupedImportId ? [p.groupedImportId] : []));
  for (const [index, item] of manifest.products.entries()) {
    const row = index + 1;
    try {
      const product = readProduct(item, row, files, version);
      const key = product.name.toLowerCase();
      if (identities.has(product.importId) || names.has(key)) {
        duplicates.push({ row, name: product.name, reason: "Product already exists or appears earlier in this file." });
        continue;
      }
      identities.add(product.importId);
      names.set(key, "");
      rows.push(product);
    } catch (error) {
      invalid.push({
        row,
        name: typeof item?.name === "string" ? item.name.slice(0, 120) : "Product",
        reason: error instanceof Error ? error.message : "Invalid product",
      });
    }
  }
  return { rows, invalid, duplicates, files };
}

export function previewGrouped(row: GroupedProduct) {
  return {
    row: row.row,
    name: row.name,
    category: row.category,
    price: row.price,
    stock: row.colors.reduce((sum, color) => sum + color.stock, 0),
    color: row.colors.map((color) => color.name).join(", "),
    sizes: [...new Set(row.colors.flatMap((color) => color.sizes))],
    images: row.colors.reduce((sum, color) => sum + color.photos.length, 0) + (row.cover ? 1 : 0),
    isActive: false,
    featured: false,
    heroFeatured: false,
  };
}

export async function importGrouped(
  product: GroupedProduct,
  files: Map<string, Buffer>,
  alloc: Awaited<ReturnType<typeof createAllocator>>,
): Promise<RowResult> {
  const images: string[] = [];
  try {
    const galleries: [string, string[]][] = [];
    for (const color of product.colors) {
      const gallery: string[] = [];
      for (const path of color.photos) {
        const saved = await saveImage(files.get(path)!, "jpg", product.name);
        images.push(saved);
        gallery.push(saved);
      }
      galleries.push([color.name, gallery]);
    }
    let coverImage: string | null = null;
    if (product.cover) {
      coverImage = await saveImage(files.get(product.cover)!, "jpg", `${product.name} cover`);
      images.push(coverImage);
    }
    const color = product.colors[0].name;
    const sku = alloc.sku(product.category, color);
    const slug = alloc.slug(product.name);
    const variants = product.colors.flatMap((option) => {
      // v2: exact stock per size as staff entered it. v1: split the color total across sizes.
      const stocks = option.perSize ?? splitStock(option.stock, option.sizes.length);
      return option.sizes.map((size, i) => ({
        color: option.name, size, sku: alloc.variantSku(`${sku}-${colorCode(option.name)}`, size), stock: stocks[i],
      }));
    });
    const colorSwatches = Object.fromEntries(product.colors.flatMap((c) => (c.swatch ? [[c.name, c.swatch] as const] : [])));
    await prisma.product.create({
      data: {
        groupedImportId: product.importId,
        name: product.name,
        slug,
        sku,
        description: product.description,
        category: product.category,
        price: product.price,
        compareAt: product.compareAt,
        currency: "USD",
        material: product.material,
        images: images.filter((path) => path !== coverImage),
        colorImages: Object.fromEntries(galleries),
        colorSwatches,
        coverImage,
        color,
        sizes: [...new Set(variants.map((variant) => variant.size))],
        stock: variants.reduce((sum, variant) => sum + variant.stock, 0),
        isActive: false,
        variants: { create: variants },
      },
    });
    return { row: product.row, name: product.name, status: "created", slug, sku, isActive: false, images: images.length };
  } catch (error) {
    await deleteUploads(images);
    const reason = error instanceof Error ? error.message : "Unexpected error";
    return { row: product.row, name: product.name, status: "failed", reason: reason.includes("Unique constraint") ? "Duplicate product or SKU. Refresh the preview before retrying." : reason };
  }
}
