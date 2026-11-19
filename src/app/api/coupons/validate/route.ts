import { checkCoupon } from "@/lib/coupons";
import { fail, json, readBody, str } from "@/lib/http";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  const subtotal = Number(body.subtotal);
  if (!Number.isFinite(subtotal) || subtotal < 0) return fail("Invalid subtotal");

  const result = await checkCoupon(str(body.code, 40), Math.round(subtotal));
  if (!result.ok) return fail(result.error, 422);
  return json({ coupon: result.coupon, discount: result.discount });
}
