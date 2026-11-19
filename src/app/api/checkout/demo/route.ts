import { createPendingOrder, finalizeOrder, prepareCheckout, setPaymentRef } from "@/lib/checkout.server";
import { fail, json, readBody } from "@/lib/http";

/**
 * Local demo checkout (NEXT_PUBLIC_DEMO_CHECKOUT=true): runs the full order
 * pipeline — re-pricing, order + items, stock decrement, coupon use — without
 * contacting a payment provider. Disabled unless the flag is set.
 */
export async function POST(req: Request) {
  if (process.env.NEXT_PUBLIC_DEMO_CHECKOUT !== "true") return fail("Demo checkout is disabled.", 403);

  const prep = await prepareCheckout(await readBody(req));
  if (!prep.ok) return fail(prep.error, prep.status);

  const order = await createPendingOrder(prep.data.quote, {
    userId: prep.data.userId,
    provider: null,
    notes: "Demo checkout — no payment was captured.",
  });
  await setPaymentRef(order.id, `demo_${order.id}`);
  await finalizeOrder(order.id);

  return json({ orderNumber: order.orderNumber }, 201);
}
