import { abandonOrder, reconcileStripeOrder } from "@/lib/checkout.server";
import { fail, json } from "@/lib/http";
import { getStripe } from "@/lib/payments/stripe";
import { prisma } from "@/lib/prisma";

/**
 * Stripe webhook (safety net if the shopper closes the tab after paying).
 * Local: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`
 * and put the printed signing secret in STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return fail("Webhook not configured", 503);

  const signature = req.headers.get("stripe-signature");
  if (!signature) return fail("Missing signature", 400);

  let event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return fail("Invalid signature", 400);
  }

  if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
    const pi = event.data.object;
    const order = await prisma.order.findUnique({ where: { paymentRef: pi.id } });
    if (order) {
      if (event.type === "payment_intent.succeeded") await reconcileStripeOrder(order);
      else await abandonOrder(order.orderNumber);
    }
  }
  return json({ received: true });
}
