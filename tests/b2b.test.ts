/*
 * Focused tests for the B2B catalogue: WhatsApp link rules, public-copy validation and the
 * ZIP contract (preview only — nothing is written).
 *
 *   npm test        (tsx --conditions react-server --test tests/*.test.ts)
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { parseListingCopy, ListingError } from "@/lib/b2b/listing.server";
import { parseEnquiry, EnquiryError } from "@/lib/b2b/enquiry.server";
import { ArchiveError, parseB2BUpload } from "@/lib/b2b/import.server";
import { normalizeWhatsAppNumber, quoteMessage, whatsappLink } from "@/lib/b2b/whatsapp";
import { B2B_CATEGORIES, validSubcategory } from "@/lib/b2b/taxonomy";

/* ───────────── helpers ───────────── */

/** Minimal JPEG: SOI + SOF0 carrying the dimensions. The importer sniffs magic bytes + SOF only. */
function jpeg(w: number, h: number) {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x01, 0x01, 0x11, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]), sof, Buffer.alloc(32), Buffer.from([0xff, 0xd9])]);
}

/** Stored (uncompressed) ZIP, like the staff tool writes. */
function zip(entries: Record<string, Buffer | string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(entries)) {
    const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(body.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, dir, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

const importId = (seed: string) => createHash("sha256").update(`test-${seed}-${Date.now()}-${Math.random()}`).digest("hex");

function product(index: number, overrides: Record<string, unknown> = {}) {
  const id = importId(String(index));
  return {
    importId: id,
    reference: `HT-B2B-${id.slice(0, 12).toUpperCase()}`,
    brand: "Hittica",
    status: "DRAFT",
    category: "equestrian",
    subcategory: "english-saddles",
    title: "Black English Saddle",
    summary: "A classic black all-purpose English saddle for tack shop assortments and private-label ranges.",
    description: "The classic black finish gives this all-purpose English saddle a straightforward place in a tack shop assortment or private-label range.",
    highlights: ["Classic black finish"],
    customization: ["Seat size and finish", "Branding and packaging"],
    specifications: [{ label: "Seat sizes", value: "16–18 inch" }, { label: "Approximate weight", value: "6–8 kg depending on size" }],
    image: `images/p${index}-hero.jpg`,
    ...overrides,
  };
}

const manifest = (products: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ schema: "hittica-b2b-catalog", version: 1, products, ...extra });

/* ───────────── taxonomy ───────────── */

test("eight B2B categories with the staff tool's subcategories", () => {
  assert.deepEqual(
    B2B_CATEGORIES.map((c) => c.slug),
    ["belts", "wallets", "bags", "jackets", "shoes", "sandals", "equestrian", "pet-products"],
  );
  assert.equal(B2B_CATEGORIES.find((c) => c.slug === "equestrian")!.subcategories.length, 11);
  assert.equal(B2B_CATEGORIES.find((c) => c.slug === "pet-products")!.subcategories.length, 4);
  assert.ok(validSubcategory("equestrian", "english-saddles"));
  assert.ok(!validSubcategory("belts", "english-saddles"));
  assert.ok(validSubcategory("belts", null));
});

/* ───────────── WhatsApp ───────────── */

test("WhatsApp numbers normalise to wa.me digits; junk is rejected", () => {
  assert.equal(normalizeWhatsAppNumber("+44 7700 900123"), "447700900123");
  assert.equal(normalizeWhatsAppNumber("0044 7700 900123"), "447700900123");
  assert.equal(normalizeWhatsAppNumber("(1) 555-123-4567"), "15551234567");
  assert.equal(normalizeWhatsAppNumber(""), null);
  assert.equal(normalizeWhatsAppNumber("07700 900123"), null); // national format: no country code
  assert.equal(normalizeWhatsAppNumber("12345"), null);
  assert.equal(normalizeWhatsAppNumber("call me"), null);
  assert.equal(normalizeWhatsAppNumber(undefined), null);
});

test("WhatsApp message is Hittica-only, encoded, and keeps contact details out by default", () => {
  const msg = quoteMessage({
    title: "Black English Saddle",
    reference: "HT-B2B-ABCDEF123456",
    quantity: "200",
    country: "United Kingdom",
    url: "https://hittica.store/b2b/product/black-english-saddle-123456",
  });
  assert.match(msg, /^Hello Hittica, I would like a B2B quote for Black English Saddle, reference HT-B2B-ABCDEF123456\./);
  assert.match(msg, /approximate quantity is 200 and destination is United Kingdom/);
  assert.ok(!/This is /.test(msg));
  assert.ok(/This is Ada, Acme\./.test(quoteMessage({ title: "X", from: "Ada, Acme" })));
  const link = whatsappLink("447700900123", msg);
  assert.ok(link.startsWith("https://wa.me/447700900123?text="));
  assert.equal(decodeURIComponent(link.split("?text=")[1]), msg);
  assert.ok(!link.includes(" "));
  assert.match(quoteMessage({}), /^Hello Hittica/);
});

/* ───────────── public copy validation ───────────── */

test("listing copy: accepts clean copy, trims and returns only known fields", () => {
  const out = parseListingCopy({ ...product(1), extra: "ignored", price: 100 });
  assert.deepEqual(Object.keys(out).sort(), ["customization", "description", "highlights", "specifications", "summary", "title"]);
  assert.equal(out.specifications[0].label, "Seat sizes");
});

test("listing copy: ordinary product wording is preserved", () => {
  const out = parseListingCopy({
    ...product(1),
    title: "Standard Stance Saddle Pad",
    description: "A standard stance pad with a tm-style stamp, exported worldwide in stanchions of wool; stand-alone panels for stan dard fit.",
    highlights: ["Standard girth fit", "Quilted for stability"],
  });
  assert.equal(out.title, "Standard Stance Saddle Pad");
});

for (const [name, patch] of [
  ["a URL", { description: "See https://example.com for the supplier details of this saddle." }],
  ["a bare domain", { description: "Available from supplier-site.com for the trade, in black leather." }],
  ["an email", { summary: "Write to buyer@example.org for the full specification sheet now." }],
  ["a price", { summary: "Wholesale price starts at $45 per piece for orders of this saddle." }],
  ["a phone number", { description: "Call +91 98765 43210 to discuss the saddle and its finish options." }],
  ["the supplier name", { description: "Made by TM Exports in India with a laminated beech tree and wool panels." }],
  ["the spelling T.M. Exports", { description: "Sourced through T.M. Exports for the trade, with a laminated beech tree." }],
  ["the spelling T. M. Exports", { description: "Sourced through T. M. Exports for the trade, with a laminated beech tree." }],
  ["the spelling TM-Exports in a highlight", { highlights: ["Made via TM-Exports"] }],
  ["STAN Leather", { description: "Crafted by STAN Leather with full-grain hides and brass hardware fittings." }],
  ["stanleather (one word, lower case)", { summary: "A stanleather wallet with a slim profile for private-label ranges." }],
  ["STAN on its own", { title: "STAN Wallet" }],
  ["a supplier name in a spec value", { specifications: [{ label: "Origin", value: "T.M. Exports" }] }],
  ["a quote term in a spec label", { specifications: [{ label: "Price", value: "On request" }] }],
  ["an unknown spec key", { specifications: [{ label: "Seat", value: "16 inch", sku: "X" }] }],
  ["nine highlights", { highlights: Array.from({ length: 9 }, (_, i) => `Line ${i}`) }],
  ["a title that is too short", { title: "A" }],
] as const) {
  test(`listing copy: rejects ${name}`, () => {
    assert.throws(() => parseListingCopy({ ...product(1), ...patch }), ListingError);
  });
}

/* ───────────── enquiry validation ───────────── */

const buyer = {
  company: "Acme Tack Ltd",
  contactName: "Ada Buyer",
  email: "ada@acme.example",
  country: "United Kingdom",
  quantity: "150",
  requirements: "Black English saddles in 17 inch, private label.",
};

test("enquiry: valid request parses, quantity accepts separators", () => {
  const e = parseEnquiry({ ...buyer, quantity: "1,500", sampleRequired: true, productReference: "HT-B2B-ABCDEF123456" });
  assert.equal(e.quantity, 1500);
  assert.equal(e.sampleRequired, true);
  assert.equal(e.productReference, "HT-B2B-ABCDEF123456");
  assert.equal(parseEnquiry({ ...buyer, productReference: "not-a-reference" }).productReference, null);
});

for (const [label, patch, field] of [
  ["zero quantity", { quantity: "0" }, "quantity"],
  ["negative quantity", { quantity: "-5" }, "quantity"],
  ["fractional quantity", { quantity: "2.5" }, "quantity"],
  ["non-numeric quantity", { quantity: "lots" }, "quantity"],
  ["huge quantity", { quantity: "99999999" }, "quantity"],
  ["bad email", { email: "nope" }, "email"],
  ["missing company", { company: " " }, "company"],
  ["short requirements", { requirements: "hi" }, "requirements"],
  ["past target date", { targetDate: "2001-01-01" }, "targetDate"],
  ["bad phone", { phone: "abc" }, "phone"],
] as const) {
  test(`enquiry: rejects ${label}`, () => {
    assert.throws(
      () => parseEnquiry({ ...buyer, ...patch }),
      (err) => err instanceof EnquiryError && err.field === field,
    );
  });
}

/* ───────────── ZIP contract (preview only) ───────────── */

test("zip: a valid v1 archive parses to a ready row", async () => {
  const p = product(1);
  const { rows, invalid, duplicates } = await parseB2BUpload(zip({ "b2b.json": manifest([p]), "images/p1-hero.jpg": jpeg(640, 850) }));
  assert.equal(invalid.length, 0);
  assert.equal(duplicates.length, 0);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reference, p.reference);
  assert.equal(rows[0].subcategory, "english-saddles");
});

test("zip: wrong image size is an invalid row, not a fatal error", async () => {
  const { rows, invalid } = await parseB2BUpload(zip({ "b2b.json": manifest([product(1)]), "images/p1-hero.jpg": jpeg(640, 849) }));
  assert.equal(rows.length, 0);
  assert.match(invalid[0].reason, /640 × 850/);
});

test("zip: non-JPEG bytes are refused", async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  const { invalid } = await parseB2BUpload(zip({ "b2b.json": manifest([product(1)]), "images/p1-hero.jpg": png }));
  assert.match(invalid[0].reason, /JPEG/);
});

test("zip: unknown product fields, bad references and bad categories are invalid rows", async () => {
  const bad = [
    product(1, { price: 1000 }),
    product(2, { reference: "HT-B2B-000000000000" }),
    product(3, { category: "belts", subcategory: "english-saddles" }),
    product(4, { brand: "Someone Else" }),
    product(5, { status: "PUBLISHED" }),
  ];
  const images = Object.fromEntries(bad.map((_, i) => [`images/p${i + 1}-hero.jpg`, jpeg(640, 850)]));
  const { rows, invalid } = await parseB2BUpload(zip({ "b2b.json": manifest(bad), ...images }));
  assert.equal(rows.length, 0);
  assert.equal(invalid.length, 5);
});

test("zip: an image path that doesn't match the product position is invalid", async () => {
  const { invalid } = await parseB2BUpload(zip({ "b2b.json": manifest([product(1, { image: "images/p2-hero.jpg" })]), "images/p1-hero.jpg": jpeg(640, 850) }));
  assert.match(invalid[0].reason, /image path/);
});

test("zip: a repeated importId in one file is reported as a duplicate", async () => {
  const a = product(1);
  const b = { ...product(2), importId: a.importId, reference: a.reference };
  const { rows, duplicates } = await parseB2BUpload(
    zip({ "b2b.json": manifest([a, b]), "images/p1-hero.jpg": jpeg(640, 850), "images/p2-hero.jpg": jpeg(640, 850) }),
  );
  assert.equal(rows.length, 1);
  assert.equal(duplicates.length, 1);
});

for (const [name, entries, pattern] of [
  ["a retail ZIP (products.json)", { "products.json": "{}" }, /retail product ZIP/],
  ["no manifest", { "images/p1-hero.jpg": jpeg(640, 850) }, /no b2b\.json/],
  ["path traversal", { "b2b.json": "{}", "../evil.jpg": jpeg(640, 850) }, /unexpected or unsafe/],
  ["a nested folder", { "b2b.json": "{}", "images/sub/p1-hero.jpg": jpeg(640, 850) }, /unexpected or unsafe/],
  ["an absolute path", { "b2b.json": "{}", "/images/p1-hero.jpg": jpeg(640, 850) }, /unexpected or unsafe/],
  ["a stray extra file", { "b2b.json": "{}", "notes.txt": "hi" }, /unexpected or unsafe/],
] as const) {
  test(`zip: rejects ${name}`, async () => {
    await assert.rejects(parseB2BUpload(zip(entries as Record<string, Buffer | string>)), (err) => err instanceof ArchiveError && pattern.test(err.message));
  });
}

test("zip: an unreferenced image, a missing image and a wrong schema are fatal or invalid", async () => {
  await assert.rejects(
    parseB2BUpload(zip({ "b2b.json": manifest([product(1)]), "images/p1-hero.jpg": jpeg(640, 850), "images/p2-hero.jpg": jpeg(640, 850) })),
    /not referenced/,
  );
  const missing = await parseB2BUpload(zip({ "b2b.json": manifest([product(1)]) }));
  assert.equal(missing.rows.length, 0);
  assert.match(missing.invalid[0].reason, /missing/);
  await assert.rejects(parseB2BUpload(zip({ "b2b.json": JSON.stringify({ schema: "other", version: 1, products: [] }) })), /wrong schema/);
  await assert.rejects(parseB2BUpload(zip({ "b2b.json": manifest([product(1)], { extra: true }), "images/p1-hero.jpg": jpeg(640, 850) })), /unexpected fields/);
  await assert.rejects(parseB2BUpload(zip({ "b2b.json": manifest([]) })), /1 to 10/);
});

test("zip: ten listings are accepted and eleven are refused", async () => {
  const products = Array.from({ length: 10 }, (_, i) => product(i + 1));
  const images = Object.fromEntries(products.map((_, i) => [`images/p${i + 1}-hero.jpg`, jpeg(640, 850)]));
  const result = await parseB2BUpload(zip({ "b2b.json": manifest(products), ...images }));
  assert.equal(result.rows.length, 10);
  assert.equal(result.invalid.length, 0);
  await assert.rejects(parseB2BUpload(zip({
    "b2b.json": manifest([...products, product(11)]),
    ...images,
    "images/p11-hero.jpg": jpeg(640, 850),
  })), ArchiveError);
});

test("hosted workspace pages load the relay helper before using catalogueFetch", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["Hittica-Day-One.html", "Hittica-B2B.html"]) {
    const html = readFileSync(`scripts/catalogue-tool/${file}`, "utf8");
    const helper = html.indexOf('src="/api/admin/catalogue-tool/hosted.js"');
    assert.ok(helper > 0, `${file} must load hosted.js`);
    const first = Math.min(...["catalogueFetch(", "b2b/app.js", "<script>"].map((m) => { const i = html.indexOf(m); return i < 0 ? Infinity : i; }));
    assert.ok(helper < first, `${file} must load hosted.js before the page script`);
  }
});
