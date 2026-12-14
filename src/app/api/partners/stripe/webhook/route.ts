import Stripe from "stripe";
import { fail, json } from "@/lib/http";
import { applyStripeEvent, checkoutGate } from "@/lib/payments/invoice-checkout";

/**
 * Stripe webhook for founder-invoice Checkout (test mode). Separate endpoint and signing secret from the retail store's
 * (STRIPE_PARTNERS_WEBHOOK_SECRET). Signature is verified against the raw body; unsigned or mismatched requests never
 * reach the database. Local: `stripe listen --forward-to localhost:3000/api/partners/stripe/webhook`.
 */
export async function POST(req: Request) {
  const gate = checkoutGate();
  if (!gate.enabled) return fail("Not configured", 503);
  const signature = req.headers.get("stripe-signature");
  if (!signature) return fail("Missing signature", 400);
  let event: Stripe.Event;
  try {
    event = new Stripe(process.env.STRIPE_SECRET_KEY!).webhooks.constructEvent(await req.text(), signature, process.env.STRIPE_PARTNERS_WEBHOOK_SECRET!);
  } catch {
    return fail("Invalid signature", 400);
  }
  try {
    return json({ received: true, outcome: await applyStripeEvent(event) });
  } catch (e) {
    console.error("[partners] stripe webhook failed", event.id, e instanceof Error ? e.message : "error");
    return fail("Processing failed", 500);
  }
}
