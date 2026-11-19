import { abandonOrder, createPendingOrder, prepareCheckout, setPaymentRef } from "@/lib/checkout.server";
import { fail, json, readBody } from "@/lib/http";
import { getStripe } from "@/lib/payments/stripe";

/**
 * Creates the order (UNPAID) and a matching Stripe PaymentIntent for the
 * server-computed total. The client confirms it with Stripe Elements, then
 * calls /api/checkout/finalize (the webhook is a safety net).
 */
export async function POST(req: Request) {
  const stripe = getStripe();
  if (!stripe) return fail("Card payments are not configured.", 503);

  const prep = await prepareCheckout(await readBody(req));
  if (!prep.ok) return fail(prep.error, prep.status);
  const { quote, userId } = prep.data;

  const order = await createPendingOrder(quote, { userId, provider: "STRIPE" });
  try {
    const intent = await stripe.paymentIntents.create(
      {
        amount: order.total,
        currency: order.currency.toLowerCase(),
        automatic_payment_methods: { enabled: true },
        receipt_email: order.email,
        description: `Hittica order ${order.orderNumber}`,
        metadata: { orderId: order.id, orderNumber: order.orderNumber },
        shipping: {
          name: quote.request.address.name,
          phone: quote.request.address.phone ?? undefined,
          address: {
            line1: quote.request.address.line1,
            line2: quote.request.address.line2 ?? undefined,
            city: quote.request.address.city,
            state: quote.request.address.state ?? undefined,
            postal_code: quote.request.address.postalCode,
            country: quote.request.address.country,
          },
        },
      },
      { idempotencyKey: `pi-${order.id}` },
    );
    await setPaymentRef(order.id, intent.id);
    return json({ clientSecret: intent.client_secret, orderNumber: order.orderNumber, total: order.total }, 201);
  } catch (err) {
    await abandonOrder(order.orderNumber);
    return fail(err instanceof Error ? err.message : "Could not start card payment.", 502);
  }
}
