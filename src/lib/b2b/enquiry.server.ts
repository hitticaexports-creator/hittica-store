import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { isEmail, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export const MAX_QUANTITY = 10_000_000;

export class EnquiryError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export interface EnquiryInput {
  company: string;
  contactName: string;
  email: string;
  country: string;
  quantity: number;
  requirements: string;
  phone: string | null;
  specs: string | null;
  branding: string | null;
  packaging: string | null;
  sampleRequired: boolean;
  targetDate: string | null;
  productReference: string | null;
}

const optional = (v: unknown, max: number) => str(v, max) || null;

/** Validates a buyer's quote request. Throws `EnquiryError` with the offending field. */
export function parseEnquiry(body: Record<string, unknown>): EnquiryInput {
  const company = str(body.company, 120);
  if (company.length < 2) throw new EnquiryError("Please enter your company name.", "company");
  const contactName = str(body.contactName, 100);
  if (contactName.length < 2) throw new EnquiryError("Please enter a contact name.", "contactName");
  const email = str(body.email, 254).toLowerCase();
  if (!isEmail(email)) throw new EnquiryError("Please enter a valid business email.", "email");
  const country = str(body.country, 80);
  if (country.length < 2) throw new EnquiryError("Please enter the destination country.", "country");

  const rawQty = typeof body.quantity === "string" ? body.quantity.replace(/[,\s]/g, "") : body.quantity;
  const quantity = typeof rawQty === "number" ? rawQty : /^\d{1,9}$/.test(String(rawQty ?? "")) ? Number(rawQty) : NaN;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new EnquiryError(`Enter a whole number of pieces between 1 and ${MAX_QUANTITY.toLocaleString("en-US")}.`, "quantity");
  }

  const requirements = str(body.requirements, 2000);
  if (requirements.length < 10) throw new EnquiryError("Tell us a little about what you need (at least 10 characters).", "requirements");

  const phone = optional(body.phone, 30);
  if (phone && !/^\+?[\d\s().-]{6,30}$/.test(phone)) throw new EnquiryError("Enter a valid phone or WhatsApp number, or leave it blank.", "phone");

  let targetDate = optional(body.targetDate, 10);
  if (targetDate) {
    const when = /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? Date.parse(`${targetDate}T00:00:00Z`) : NaN;
    const now = Date.now();
    if (!Number.isFinite(when) || when < now - 86_400_000 || when > now + 3 * 365 * 86_400_000) {
      throw new EnquiryError("Choose a target date within the next three years, or leave it blank.", "targetDate");
    }
  } else targetDate = null;

  return {
    company,
    contactName,
    email,
    country,
    quantity,
    requirements,
    phone,
    specs: optional(body.specs, 1000),
    branding: optional(body.branding, 1000),
    packaging: optional(body.packaging, 1000),
    sampleRequired: body.sampleRequired === true,
    targetDate,
    productReference: /^HT-B2B-[0-9A-F]{12}$/.test(str(body.productReference, 32)) ? str(body.productReference, 32) : null,
  };
}

/** HMAC of the client IP — used only to throttle repeat submissions, never stored in clear. */
export function hashIp(req: Request): string | null {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "").trim();
  if (!ip) return null;
  return createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "hittica").update(ip).digest("hex").slice(0, 32);
}

/** Per-IP and per-email limits over the last hour. Returns true when the request should be refused. */
export async function tooManyEnquiries(email: string, ipHash: string | null) {
  const since = new Date(Date.now() - 3_600_000);
  const [byEmail, byIp] = await Promise.all([
    prisma.b2BEnquiry.count({ where: { email, createdAt: { gte: since } } }),
    ipHash ? prisma.b2BEnquiry.count({ where: { ipHash, createdAt: { gte: since } } }) : Promise.resolve(0),
  ]);
  return byEmail >= 3 || byIp >= 6;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newReference = () => `HQ-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

/** Saves the enquiry, snapshotting the trusted product title/reference from the catalogue. */
export async function createEnquiry(input: EnquiryInput, ipHash: string | null) {
  const product = input.productReference
    ? await prisma.b2BProduct.findFirst({
        where: { reference: input.productReference, status: "PUBLISHED" },
        select: { id: true, title: true, reference: true },
      })
    : null;
  if (input.productReference && !product) throw new EnquiryError("That product is no longer listed. Send a general enquiry instead.", "product");

  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.b2BEnquiry.create({
        data: {
          reference: newReference(),
          productId: product?.id ?? null,
          productTitle: product?.title ?? null,
          productReference: product?.reference ?? null,
          company: input.company,
          contactName: input.contactName,
          email: input.email,
          country: input.country,
          quantity: input.quantity,
          requirements: input.requirements,
          phone: input.phone,
          specs: input.specs,
          branding: input.branding,
          packaging: input.packaging,
          sampleRequired: input.sampleRequired,
          targetDate: input.targetDate,
          ipHash,
        },
      });
    } catch (error) {
      if (attempt < 4 && error instanceof Error && error.message.includes("Unique constraint")) continue;
      throw error;
    }
  }
}
