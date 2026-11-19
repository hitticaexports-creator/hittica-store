import "server-only";
import { dollarsToCents } from "@/lib/admin/api";

export interface CouponInput {
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  value: number;
  minOrderAmount: number | null;
  maxUses: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}

/** "2026-12-31" → Date at the start (or end) of that UTC day; null when blank. */
function day(v: unknown, endOfDay: boolean): Date | null | "invalid" {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return "invalid";
  const d = new Date(`${v}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

export function parseCouponInput(body: Record<string, unknown>): { ok: true; data: CouponInput } | { ok: false; error: string } {
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { ok: false, error: "Code: 3–32 letters, numbers, dashes or underscores." };

  const discountType = body.discountType === "FIXED" ? "FIXED" : body.discountType === "PERCENTAGE" ? "PERCENTAGE" : null;
  if (!discountType) return { ok: false, error: "Choose percentage or fixed amount." };

  let value: number;
  if (discountType === "PERCENTAGE") {
    value = Number(body.value);
    if (!Number.isInteger(value) || value < 1 || value > 100) return { ok: false, error: "Percentage must be a whole number from 1 to 100." };
  } else {
    const cents = dollarsToCents(body.value);
    if (!cents || cents < 100) return { ok: false, error: "Fixed discount must be at least $1." };
    value = cents;
  }

  const minOrderAmount = dollarsToCents(body.minOrderAmount);
  if (body.minOrderAmount && minOrderAmount === null) return { ok: false, error: "Minimum order must be a USD amount." };

  let maxUses: number | null = null;
  if (body.maxUses !== null && body.maxUses !== undefined && body.maxUses !== "") {
    maxUses = Number(body.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1) return { ok: false, error: "Usage limit must be a whole number (or blank for unlimited)." };
  }

  const startsAt = day(body.startsAt, false);
  const expiresAt = day(body.expiresAt, true);
  if (startsAt === "invalid" || expiresAt === "invalid") return { ok: false, error: "Dates must be valid days." };
  if (startsAt && expiresAt && expiresAt <= startsAt) return { ok: false, error: "The expiry must be after the start date." };

  const description = typeof body.description === "string" ? body.description.trim().slice(0, 140) || null : null;

  return {
    ok: true,
    data: { code, description, discountType, value, minOrderAmount, maxUses, startsAt, expiresAt, isActive: body.isActive !== false },
  };
}
