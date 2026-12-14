import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { isEmail, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  FOUNDER_CATEGORIES,
  FOUNDER_STAGES,
  FOUNDER_TRACKS,
  PRIVACY_CONSENT_VERSION,
  RFQ_CATEGORIES,
  RFQ_MAX_LINES,
  RFQ_TIMINGS,
} from "@/lib/partners/journey";
import { partnerHosts, requestHost } from "@/lib/partners/site";

export class SubmissionError extends Error {
  constructor(
    message: string,
    readonly field?: string,
    readonly status = 422,
  ) {
    super(message);
  }
}

const optional = (v: unknown, max: number) => str(v, max) || null;
const KEY = /^[A-Za-z0-9_-]{16,64}$/;

/** Idempotency key: client-generated per form session, so a retried/double-clicked submit maps to one record. */
export function idempotencyKey(body: Record<string, unknown>): string {
  const key = str(body.idempotencyKey, 64);
  if (!KEY.test(key)) throw new SubmissionError("Please reload the page and try again.", undefined, 400);
  return key;
}

/**
 * Same-site check for browser form posts. A request must carry an Origin (or Referer) whose host is
 * the host it was sent to, a partner/retail host we know about, or — in dev/preview — localhost.
 */
export function originAllowed(req: Request): boolean {
  const raw = req.headers.get("origin") ?? req.headers.get("referer");
  if (!raw) return false;
  let host: string;
  try {
    host = new URL(raw).host.toLowerCase();
  } catch {
    return false;
  }
  const own = requestHost(req).toLowerCase();
  if (own && host === own) return true;
  const bare = host.replace(/:\d+$/, "");
  if (partnerHosts().includes(bare)) return true;
  return process.env.NODE_ENV !== "production" && (bare === "localhost" || bare.endsWith(".localhost") || bare === "127.0.0.1");
}

/** HMAC of the client IP — used only to throttle repeats, never stored in clear. */
export function hashIp(req: Request): string | null {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "").trim();
  if (!ip) return null;
  return createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "hittica").update(ip).digest("hex").slice(0, 32);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newReference = (prefix: string) => `${prefix}-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
const uniqueOn = (e: unknown, field: string) => JSON.stringify((e as { meta?: unknown }).meta ?? "").includes(field);

/* ───────────────────────── Founder application ───────────────────────── */

export interface FounderInput {
  fullName: string;
  email: string;
  country: string;
  phone: string | null;
  brandName: string | null;
  track: string;
  categories: string[];
  stage: string;
  audience: string | null;
  message: string;
}

export function parseFounder(body: Record<string, unknown>): FounderInput {
  const fullName = str(body.fullName, 100);
  if (fullName.length < 2) throw new SubmissionError("Please enter your full name.", "fullName");
  const email = str(body.email, 254).toLowerCase();
  if (!isEmail(email)) throw new SubmissionError("Please enter a valid email address.", "email");
  const country = str(body.country, 80);
  if (country.length < 2) throw new SubmissionError("Please enter your country.", "country");
  const phone = optional(body.phone, 30);
  if (phone && !/^\+?[\d\s().-]{6,30}$/.test(phone)) throw new SubmissionError("Enter a valid phone number, or leave it blank.", "phone");
  const track = str(body.track, 12);
  if (!FOUNDER_TRACKS.some(([k]) => k === track)) throw new SubmissionError("Choose catalog, custom or not sure.", "track");
  const stage = str(body.stage, 12);
  if (!FOUNDER_STAGES.some(([k]) => k === stage)) throw new SubmissionError("Tell us where your brand is today.", "stage");
  const categories = Array.isArray(body.categories)
    ? [...new Set(body.categories.filter((c): c is string => typeof c === "string" && (FOUNDER_CATEGORIES as readonly string[]).includes(c)))]
    : [];
  if (!categories.length) throw new SubmissionError("Choose at least one product category.", "categories");
  const message = str(body.message, 2000);
  if (message.length < 20) throw new SubmissionError("Tell us a little about your brand idea (at least 20 characters).", "message");
  if (body.consent !== true || str(body.consentVersion, 20) !== PRIVACY_CONSENT_VERSION) {
    throw new SubmissionError("Please confirm the privacy notice and that we may contact you about your application.", "consent");
  }

  return {
    fullName,
    email,
    country,
    phone,
    brandName: optional(body.brandName, 100),
    track,
    categories,
    stage,
    audience: optional(body.audience, 500),
    message,
  };
}

export async function createFounderApplication(input: FounderInput, key: string, ipHash: string | null) {
  const existing = await prisma.founderApplication.findUnique({ where: { idempotencyKey: key } });
  if (existing) return { application: existing, replay: true };

  const since = new Date(Date.now() - 3_600_000);
  const [byEmail, byIp] = await Promise.all([
    prisma.founderApplication.count({ where: { email: input.email, createdAt: { gte: since } } }),
    ipHash ? prisma.founderApplication.count({ where: { ipHash, createdAt: { gte: since } } }) : Promise.resolve(0),
  ]);
  if (byEmail >= 3 || byIp >= 6) {
    throw new SubmissionError("We have received several applications from you recently. Please wait a little before sending another.", undefined, 429);
  }

  for (let attempt = 0; ; attempt++) {
    try {
      const application = await prisma.founderApplication.create({
        data: {
          reference: newReference("HF"),
          idempotencyKey: key,
          ...input,
          categories: input.categories,
          consentVersion: PRIVACY_CONSENT_VERSION,
          consentAt: new Date(),
          history: [{ at: new Date().toISOString(), from: null, to: "APPLIED", by: "applicant" }],
          ipHash,
        },
      });
      return { application, replay: false };
    } catch (error) {
      if (isUnique(error) && uniqueOn(error, "idempotencyKey")) {
        const raced = await prisma.founderApplication.findUnique({ where: { idempotencyKey: key } });
        if (raced) return { application: raced, replay: true };
      }
      if (attempt < 4 && isUnique(error)) continue;
      throw error;
    }
  }
}

/* ───────────────────────── B2B RFQ ───────────────────────── */

export interface RfqInput {
  company: string;
  contactName: string;
  email: string;
  phone: string | null;
  country: string;
  businessType: string | null;
  timing: string;
  customisation: string | null;
  notes: string | null;
  lines: { reference: string; quantity: number }[];
  general: boolean;
}

const MAX_QTY = 1_000_000;

export function parseRfq(body: Record<string, unknown>): RfqInput {
  const company = str(body.company, 120);
  if (company.length < 2) throw new SubmissionError("Please enter your company name.", "company");
  const contactName = str(body.contactName, 100);
  if (contactName.length < 2) throw new SubmissionError("Please enter a contact name.", "contactName");
  const email = str(body.email, 254).toLowerCase();
  if (!isEmail(email)) throw new SubmissionError("Please enter a valid business email.", "email");
  const country = str(body.country, 80);
  if (country.length < 2) throw new SubmissionError("Please enter the destination country.", "country");
  const phone = optional(body.phone, 30);
  if (phone && !/^\+?[\d\s().-]{6,30}$/.test(phone)) throw new SubmissionError("Enter a valid phone number, or leave it blank.", "phone");
  const timing = str(body.timing, 12);
  if (!RFQ_TIMINGS.some(([k]) => k === timing)) throw new SubmissionError("Tell us when you need the goods.", "timing");

  const general = body.general === true;
  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  if (general) {
    if (rawLines.length) throw new SubmissionError("A general enquiry cannot include products.", "lines");
    if (str(body.notes, 1500).length < 10) throw new SubmissionError("Tell us what you are looking for (at least 10 characters).", "notes");
  } else if (!rawLines.length) throw new SubmissionError("Add at least one product to your request.", "lines");
  if (rawLines.length > RFQ_MAX_LINES) throw new SubmissionError(`A request can include up to ${RFQ_MAX_LINES} products.`, "lines");
  const seen = new Set<string>();
  const lines = rawLines.map((raw) => {
    const row = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const reference = str(row.reference, 32);
    if (!/^HT-B2B-[0-9A-F]{12}$/.test(reference)) throw new SubmissionError("One of the products in your request is not valid.", "lines");
    if (seen.has(reference)) throw new SubmissionError("A product appears twice in your request.", "lines");
    seen.add(reference);
    const q = typeof row.quantity === "string" ? row.quantity.replace(/[,\s]/g, "") : row.quantity;
    const quantity = typeof q === "number" ? q : /^\d{1,9}$/.test(String(q ?? "")) ? Number(q) : NaN;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
      throw new SubmissionError(`Quantities must be whole numbers between 1 and ${MAX_QTY.toLocaleString("en-US")}.`, "lines");
    }
    return { reference, quantity };
  });

  return {
    company,
    contactName,
    email,
    phone,
    country,
    businessType: optional(body.businessType, 80),
    timing,
    customisation: optional(body.customisation, 1500),
    notes: optional(body.notes, 1500),
    lines,
    general,
  };
}

export async function createRfq(input: RfqInput, key: string, ipHash: string | null) {
  const include = { items: true } as const;
  const existing = await prisma.partnerRfq.findUnique({ where: { idempotencyKey: key }, include });
  if (existing) return { rfq: existing, replay: true };

  const since = new Date(Date.now() - 3_600_000);
  const [byEmail, byIp] = await Promise.all([
    prisma.partnerRfq.count({ where: { email: input.email, createdAt: { gte: since } } }),
    ipHash ? prisma.partnerRfq.count({ where: { ipHash, createdAt: { gte: since } } }) : Promise.resolve(0),
  ]);
  if (byEmail >= 3 || byIp >= 6) {
    throw new SubmissionError("We have received several requests from you recently. Please wait a little before sending another.", undefined, 429);
  }

  // Only published Equestrian / Pet listings are quotable. General enquiries are accepted only while none is live.
  const live = await prisma.b2BProduct.count({ where: { status: "PUBLISHED", category: { in: [...RFQ_CATEGORIES] } } });
  if (input.general && live > 0) {
    throw new SubmissionError("Products are available to quote. Please add them to your request.", "lines");
  }
  // Snapshot title/category from the catalogue; never trust client-supplied text.
  const products = await prisma.b2BProduct.findMany({
    where: { status: "PUBLISHED", category: { in: [...RFQ_CATEGORIES] }, reference: { in: input.lines.map((l) => l.reference) } },
    select: { reference: true, title: true, category: true, subcategory: true },
  });
  const byRef = new Map(products.map((p) => [p.reference, p]));
  for (const line of input.lines) {
    if (!byRef.has(line.reference)) throw new SubmissionError("A product in your request is no longer listed. Remove it and try again.", "lines");
  }

  for (let attempt = 0; ; attempt++) {
    try {
      const rfq = await prisma.partnerRfq.create({
        data: {
          reference: newReference("HR"),
          idempotencyKey: key,
          company: input.company,
          contactName: input.contactName,
          email: input.email,
          phone: input.phone,
          country: input.country,
          businessType: input.businessType,
          timing: input.timing,
          customisation: input.customisation,
          notes: input.notes,
          isGeneral: input.general,
          history: [{ at: new Date().toISOString(), from: null, to: "NEW", by: "buyer" }],
          ipHash,
          items: {
            create: input.lines.map((l) => {
              const p = byRef.get(l.reference)!;
              return { reference: p.reference, title: p.title, category: p.category, subcategory: p.subcategory, quantity: l.quantity };
            }),
          },
        },
        include,
      });
      return { rfq, replay: false };
    } catch (error) {
      if (isUnique(error) && uniqueOn(error, "idempotencyKey")) {
        const raced = await prisma.partnerRfq.findUnique({ where: { idempotencyKey: key }, include });
        if (raced) return { rfq: raced, replay: true };
      }
      if (attempt < 4 && isUnique(error)) continue;
      throw error;
    }
  }
}
