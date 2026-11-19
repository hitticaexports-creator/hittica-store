import "server-only";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/format";

export type CouponCheck =
  | {
      ok: true;
      coupon: {
        code: string;
        description: string | null;
        discountType: "PERCENTAGE" | "FIXED";
        value: number;
      };
      discount: number;
    }
  | { ok: false; error: string };

/** Validates a coupon code against the Coupon table for a given subtotal (cents). */
export async function checkCoupon(rawCode: string, subtotal: number): Promise<CouponCheck> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: "Enter a promo code." };

  const c = await prisma.coupon.findUnique({ where: { code } });
  const now = new Date();
  if (!c || !c.isActive) return { ok: false, error: "That code isn't valid." };
  if (c.startsAt && c.startsAt > now) return { ok: false, error: "That code isn't active yet." };
  if (c.expiresAt && c.expiresAt < now) return { ok: false, error: "That code has expired." };
  if (c.maxUses !== null && c.usedCount >= c.maxUses)
    return { ok: false, error: "That code has reached its limit." };
  if (c.minOrderAmount !== null && subtotal < c.minOrderAmount)
    return { ok: false, error: `Spend ${formatPrice(c.minOrderAmount)} or more to use this code.` };

  const raw = c.discountType === "PERCENTAGE" ? Math.round((subtotal * c.value) / 100) : c.value;
  return {
    ok: true,
    coupon: { code: c.code, description: c.description, discountType: c.discountType, value: c.value },
    discount: Math.min(raw, subtotal),
  };
}
