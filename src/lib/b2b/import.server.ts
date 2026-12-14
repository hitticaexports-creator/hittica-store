import "server-only";
import { deleteUploads, saveImage, sniffImage } from "@/lib/admin/images.server";
import { jpegSize } from "@/lib/admin/grouped-import.server";
import { slugify } from "@/lib/admin/products.server";
import { ListingError, parseCategory, parseListingCopy, type ListingCopy } from "@/lib/b2b/listing.server";
import { b2bCategory, b2bSubcategory } from "@/lib/b2b/taxonomy";
import { prisma } from "@/lib/prisma";

/*
 * Dedicated importer for the staff tool's `hittica-b2b-catalogue.zip` (schema
 * "hittica-b2b-catalog", version 1). Drafts only — publication is a separate admin action.
 *
 * Nothing here touches retail products, prices, stock or SKUs.
 */

export const MAX_B2B_ZIP_BYTES = 20 * 1024 * 1024;
export const MAX_B2B_PRODUCTS = 10;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const B2B_IMAGE_W = 640;
export const B2B_IMAGE_H = 850;

/** Fatal problem with the archive as a whole (nothing can be previewed or imported). */
export class ArchiveError extends Error {}

export interface RowIssue {
  row: number;
  name: string;
  reason: string;
}

export interface B2BRow extends ListingCopy {
  row: number;
  importId: string;
  reference: string;
  category: string;
  subcategory: string | null;
  imagePath: string;
}

const MANIFEST_KEYS = ["schema", "version", "products"];
const PRODUCT_KEYS = [
  "importId", "reference", "brand", "status", "category", "subcategory",
  "title", "summary", "description", "highlights", "customization", "specifications", "image",
];

/**
 * The preparation tool writes uncompressed (stored) entries with sizes in each local header.
 * Only `b2b.json` and `images/pN-hero.jpg` are accepted — anything else (including path
 * traversal, nested folders, absolute paths or duplicates) is rejected outright.
 */
function readArchive(file: ArrayBuffer) {
  const bytes = Buffer.from(file);
  if (bytes.length > MAX_B2B_ZIP_BYTES) throw new ArchiveError("The ZIP is larger than 20 MiB. Export a smaller batch.");
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 4 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    if (offset + 30 > bytes.length) throw new ArchiveError("The ZIP contains a truncated file header.");
    const flags = bytes.readUInt16LE(offset + 6);
    const compression = bytes.readUInt16LE(offset + 8);
    const size = bytes.readUInt32LE(offset + 18);
    const plainSize = bytes.readUInt32LE(offset + 22);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength + bytes.readUInt16LE(offset + 28);
    if (flags || compression || size !== plainSize || start + size > bytes.length) {
      throw new ArchiveError("Use the original ZIP exported by Hittica Listing Preparation (uncompressed entries).");
    }
    if (files.size >= MAX_B2B_PRODUCTS + 1) throw new ArchiveError("The ZIP contains too many files.");
    const name = bytes.toString("utf8", offset + 30, offset + 30 + nameLength);
    if (name === "products.json") {
      throw new ArchiveError("This looks like a retail product ZIP. Import it from Admin → Products → Bulk Upload instead.");
    }
    if (files.has(name)) throw new ArchiveError("The ZIP contains a duplicate filename.");
    if (name !== "b2b.json" && !/^images\/p[1-9]\d*-hero\.jpg$/.test(name)) {
      throw new ArchiveError("The ZIP contains an unexpected or unsafe filename.");
    }
    files.set(name, bytes.subarray(start, start + size));
    offset = start + size;
  }
  if (offset + 4 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) {
    throw new ArchiveError("The ZIP is missing its archive directory. Export it again from Hittica Listing Preparation.");
  }
  if (!files.has("b2b.json")) throw new ArchiveError("The ZIP has no b2b.json. Use the B2B ZIP from Hittica Listing Preparation.");
  return files;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readProduct(value: unknown, row: number, files: Map<string, Buffer>): B2BRow {
  if (!isRecord(value)) throw new ListingError("Expected a product record.");
  const extra = Object.keys(value).filter((key) => !PRODUCT_KEYS.includes(key));
  if (extra.length) throw new ListingError(`Unexpected field${extra.length > 1 ? "s" : ""}: ${extra.slice(0, 3).join(", ")}.`);
  if (value.brand !== "Hittica" || value.status !== "DRAFT") throw new ListingError("B2B imports accept Hittica drafts only.");
  if (typeof value.importId !== "string" || !/^[a-f0-9]{64}$/.test(value.importId)) {
    throw new ListingError("The product is missing its import ID.");
  }
  if (
    typeof value.reference !== "string" ||
    !/^HT-B2B-[0-9A-F]{12}$/.test(value.reference) ||
    value.reference !== `HT-B2B-${value.importId.slice(0, 12).toUpperCase()}`
  ) {
    throw new ListingError("The Hittica reference does not match the import ID.");
  }
  const { category, subcategory } = parseCategory(value.category, value.subcategory);
  const copy = parseListingCopy(value);
  const expectedImage = `images/p${row}-hero.jpg`;
  if (value.image !== expectedImage) throw new ListingError(`The image path must be ${expectedImage}.`);
  const image = files.get(expectedImage);
  if (!image || image.length > MAX_IMAGE_BYTES || sniffImage(image) !== "jpg") {
    throw new ListingError("The catalogue photo is missing, too large, or not a JPEG.");
  }
  const size = jpegSize(image);
  if (!size || size.w !== B2B_IMAGE_W || size.h !== B2B_IMAGE_H) {
    throw new ListingError(
      `The catalogue photo must be exactly ${B2B_IMAGE_W} × ${B2B_IMAGE_H} px${size ? ` (got ${size.w} × ${size.h})` : ""}.`,
    );
  }
  return { row, importId: value.importId, reference: value.reference, category, subcategory, imagePath: expectedImage, ...copy };
}

/** Validates the archive and every row. Performs no writes. */
export async function parseB2BUpload(file: ArrayBuffer) {
  const files = readArchive(file);
  let manifest: unknown;
  try {
    manifest = JSON.parse(files.get("b2b.json")!.toString("utf8"));
  } catch {
    throw new ArchiveError("The B2B ZIP has an unreadable manifest.");
  }
  if (!isRecord(manifest) || manifest.schema !== "hittica-b2b-catalog") {
    throw new ArchiveError("That is not a Hittica B2B catalogue ZIP (wrong schema).");
  }
  if (Object.keys(manifest).some((key) => !MANIFEST_KEYS.includes(key))) {
    throw new ArchiveError("The B2B manifest contains unexpected fields.");
  }
  if (manifest.version !== 1) throw new ArchiveError("Unsupported B2B ZIP version. Update Hittica Listing Preparation.");
  const products = manifest.products;
  if (!Array.isArray(products) || !products.length || products.length > MAX_B2B_PRODUCTS) {
    throw new ArchiveError(`Choose a B2B ZIP with 1 to ${MAX_B2B_PRODUCTS} products.`);
  }

  // Every image in the archive must be referenced by exactly one product position.
  const referenced = new Set(products.map((_, i) => `images/p${i + 1}-hero.jpg`));
  for (const name of files.keys()) {
    if (name !== "b2b.json" && !referenced.has(name)) throw new ArchiveError(`${name} is not referenced by the manifest.`);
  }

  const existing = await prisma.b2BProduct.findMany({ select: { importId: true, reference: true } });
  const importIds = new Set(existing.map((p) => p.importId));
  const references = new Set(existing.map((p) => p.reference));

  const rows: B2BRow[] = [];
  const invalid: RowIssue[] = [];
  const duplicates: RowIssue[] = [];
  for (const [index, item] of products.entries()) {
    const row = index + 1;
    const name = isRecord(item) && typeof item.title === "string" ? item.title.slice(0, 120) : "Product";
    try {
      const product = readProduct(item, row, files);
      if (importIds.has(product.importId) || references.has(product.reference)) {
        duplicates.push({ row, name: product.title, reason: "Already imported (or repeated in this file)." });
        continue;
      }
      importIds.add(product.importId);
      references.add(product.reference);
      rows.push(product);
    } catch (error) {
      invalid.push({ row, name, reason: error instanceof ListingError ? error.message : "Invalid product record." });
    }
  }
  return { rows, invalid, duplicates, files };
}

export function previewRow(row: B2BRow, files: Map<string, Buffer>) {
  const cat = b2bCategory(row.category);
  return {
    row: row.row,
    title: row.title,
    reference: row.reference,
    category: cat?.label ?? row.category,
    subcategory: row.subcategory ? (b2bSubcategory(row.category, row.subcategory)?.label ?? null) : null,
    summary: row.summary,
    highlights: row.highlights.length,
    specifications: row.specifications.length,
    customization: row.customization.length,
    // Small inline thumbnail so staff can eyeball the approved photo before importing.
    imagePreview: `data:image/jpeg;base64,${files.get(row.imagePath)!.toString("base64")}`,
  };
}

export type ImportResult =
  | { row: number; title: string; status: "created"; id: string; reference: string }
  | { row: number; title: string; status: "failed"; reason: string };

/** Writes one draft. The uploaded photo is removed again if the database write fails. */
export async function importRow(row: B2BRow, files: Map<string, Buffer>): Promise<ImportResult> {
  let saved: string | null = null;
  try {
    saved = await saveImage(files.get(row.imagePath)!, "jpg", `b2b-${row.title}`);
    const created = await prisma.b2BProduct.create({
      data: {
        importId: row.importId,
        reference: row.reference,
        slug: await freeSlug(row.title, row.reference),
        category: row.category,
        subcategory: row.subcategory,
        title: row.title,
        summary: row.summary,
        description: row.description,
        highlights: row.highlights,
        customization: row.customization,
        specifications: row.specifications,
        image: saved,
        status: "DRAFT",
      },
      select: { id: true },
    });
    return { row: row.row, title: row.title, status: "created", id: created.id, reference: row.reference };
  } catch (error) {
    if (saved) await deleteUploads([saved]);
    const unique = error instanceof Error && error.message.includes("Unique constraint");
    return {
      row: row.row,
      title: row.title,
      status: "failed",
      reason: unique ? "Already imported. Refresh the preview before retrying." : "Could not save this draft. Please try again.",
    };
  }
}

/** Stable URL slug: title plus the tail of the Hittica reference. Fixed once created. */
async function freeSlug(title: string, reference: string) {
  const base = `${slugify(title).slice(0, 60) || "product"}-${reference.slice(-6).toLowerCase()}`;
  let slug = base;
  for (let n = 2; await prisma.b2BProduct.findUnique({ where: { slug }, select: { id: true } }); n++) slug = `${base}-${n}`;
  return slug;
}
