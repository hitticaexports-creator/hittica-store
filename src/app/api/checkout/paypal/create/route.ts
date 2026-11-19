import { abandonOrder, createPendingOrder, prepareCheckout, setPaymentRef } from "@/lib/checkout.server";
import { fail, json, readBody } from "@/lib/http";
import { createPayPalOrder, paypalConfigured } from "@/lib/payments/paypal";

/** Creates the Hittica order (UNPAID) and its PayPal order; returns the PayPal order id for the JS SDK. */
export async function POST(req: Request) {
  if (!paypalConfigured()) return fail("PayPal is not configured.", 503);

  const prep = await prepareCheckout(await readBody(req));
  if (!prep.ok) return fail(prep.error, prep.status);
  const { quote, userId } = prep.data;

  const order = await createPendingOrder(quote, { userId, provider: "PAYPAL" });
  try {
    const id = await createPayPalOrder({
      orderNumber: order.orderNumber,
      currency: order.currency,
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      total: order.total,
      items: quote.items.map((it) => ({ name: it.name, sku: it.sku, unitPrice: it.unitPrice, quantity: it.quantity })),
    });
    await setPaymentRef(order.id, id);
    return json({ id, orderNumber: order.orderNumber }, 201);
  } catch (err) {
    await abandonOrder(order.orderNumber);
    return fail(err instanceof Error ? err.message : "Could not start PayPal checkout.", 502);
  }
}
