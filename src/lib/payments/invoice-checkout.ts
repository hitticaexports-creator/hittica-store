import "server-only";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, notFound, requireAccess, type Actor } from "@/lib/portal/core";
import { recordPayment } from "@/lib/portal/finance";
import { getStripe } from "@/lib/payments/stripe";
import { partnersOrigin } from "@/lib/partners/site";

/*
 * Founder invoice payment by Stripe Checkout, TEST MODE ONLY in this build.
 *
 * Gate (all must hold): PARTNERS_STRIPE_CHECKOUT=1, STRIPE_SECRET_KEY is a *test* key (sk_test_…; a live key disables the
 * feature, it is never used), and STRIPE_PARTNERS_WEBHOOK_SECRET is set (a payment can only be reconciled by the signed
 * webhook; the success redirect never marks anything paid). Only demo invoices can be paid this way, and the settled
 * payment is recorded as method TEST, which by rule never opens a venture's operational portal. Real money stays on the
 * staff-reconciled MANUAL path until the owner approves a live Stripe flow.
 *
 * Stripe semantics used (stripe-node): checkout.sessions.create(params, { idempotencyKey }) with mode "payment" and inline
 * price_data; a Session carries our metadata and client_reference_id back on checkout.session.completed; the event is
 * verified with webhooks.constructEvent(rawBody, signatureHeader, secret); payment_status === "paid" means money settled
 * (async methods arrive later as checkout.session.async_payment_succeeded).
 */
export const CHECKOUT_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"] as const; // all two-decimal currencies
const SYSTEM_FINANCE: Actor = { id: "system:stripe-webhook", role: "FINANCE" };
const SESSION_MINUTES = 60;

export type Gate = { enabled: true } | { enabled: false; reason: string };
export function checkoutGate(env: Record<string, string | undefined> = process.env): Gate {
  if (env.PARTNERS_STRIPE_CHECKOUT !== "1") return { enabled: false, reason: "Card payment is not switched on." };
  const key = env.STRIPE_SECRET_KEY ?? "";
  if (!key.startsWith("sk_test_")) return { enabled: false, reason: key ? "Only Stripe test keys are accepted in this build." : "Stripe is not configured." };
  if (!env.STRIPE_PARTNERS_WEBHOOK_SECRET) return { enabled: false, reason: "The Stripe webhook secret is not configured." };
  return { enabled: true };
}

type StripeLike = Pick<Stripe, "checkout" | "webhooks">;

/** Creates (or returns the existing) Checkout Session for the invoice's current balance. Founders of the venture only. */
export async function startInvoiceCheckout(actor: Actor, invoiceId: string, stripe: StripeLike | null = getStripe()) {
  const gate = checkoutGate();
  if (!gate.enabled) throw new PortalError(gate.reason, 503);
  if (!stripe) throw new PortalError("Stripe is not configured.", 503);
  if (actor.role !== "FOUNDER") throw new PortalError("Only the founder can pay an invoice.", 403);
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw notFound();
  await requireAccess(actor, inv.ventureId, prisma, "onboarding");
  if (!inv.isDemo) throw new PortalError("Card payment is test-only for now. Real invoices are settled by bank transfer and confirmed by Hittica.", 422);
  if (!["ISSUED", "PART_PAID"].includes(inv.status)) throw new PortalError("This invoice cannot be paid right now.", 409);
  if (!(CHECKOUT_CURRENCIES as readonly string[]).includes(inv.currency)) throw new PortalError("Card payment is not available in this currency.", 422);
  // The amount is ALWAYS the server-side balance; nothing from the client is used.
  const amount = inv.totalCents - inv.paidCents;
  if (amount < 50) throw new PortalError("Nothing to pay on this invoice.", 409);

  const open = await prisma.invoiceCheckout.findFirst({ where: { invoiceId, status: "OPEN", amountCents: amount, currency: inv.currency, createdAt: { gt: new Date(Date.now() - (SESSION_MINUTES - 5) * 60_000) } }, orderBy: { createdAt: "desc" } });
  if (open?.url) return { url: open.url, reused: true };

  const attempt = await prisma.invoiceCheckout.count({ where: { invoiceId } });
  const base = partnersOrigin();
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      client_reference_id: inv.id,
      line_items: [{ quantity: 1, price_data: { currency: inv.currency.toLowerCase(), unit_amount: amount, product_data: { name: `Hittica Partners invoice ${inv.number}` } } }],
      metadata: { app: "hittica-partners", invoiceId: inv.id, ventureId: inv.ventureId, invoiceNumber: inv.number },
      payment_intent_data: { metadata: { app: "hittica-partners", invoiceId: inv.id, ventureId: inv.ventureId } },
      success_url: `${base}/portal/billing?card=return`,
      cancel_url: `${base}/portal/billing?card=cancelled`,
      expires_at: Math.floor(Date.now() / 1000) + SESSION_MINUTES * 60,
    },
    // Same invoice + amount + attempt number → Stripe returns the same Session for a double click / retry.
    { idempotencyKey: `partners-inv-${inv.id}-${amount}-${attempt}` },
  );
  if (!session.url || session.livemode) throw new PortalError("Stripe did not return a test checkout page.", 502);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoiceCheckout.updateMany({ where: { invoiceId, status: "OPEN" }, data: { status: "EXPIRED" } });
      await tx.invoiceCheckout.create({ data: { invoiceId, ventureId: inv.ventureId, sessionId: session.id, amountCents: amount, currency: inv.currency, livemode: false, url: session.url } });
      await audit(tx, { actor, ventureId: inv.ventureId, action: "invoice.checkout_started", entityType: "Invoice", entityId: inv.id, meta: { amount, currency: inv.currency } });
    });
  } catch (e) {
    // A concurrent identical request created the same Session first: use its row.
    const same = await prisma.invoiceCheckout.findUnique({ where: { sessionId: session.id } });
    if (!same) throw e;
  }
  return { url: session.url, reused: false };
}

export type EventOutcome = "paid" | "duplicate" | "expired" | "ignored" | "rejected" | "needs_review";

/**
 * Applies a signature-verified Stripe event. De-duplicated by event id; a Session is only ever matched to OUR checkout
 * row, and its metadata, amount, currency, mode and payment status must all agree before a payment is recorded.
 */
export async function applyStripeEvent(event: Stripe.Event): Promise<EventOutcome> {
  const handled = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.expired"];
  if (!handled.includes(event.type)) return "ignored";
  try {
    await prisma.stripeEvent.create({ data: { id: event.id, type: event.type, outcome: "received" } });
  } catch {
    return "duplicate";
  }
  const done = async (outcome: EventOutcome) => { await prisma.stripeEvent.update({ where: { id: event.id }, data: { outcome } }); return outcome; };
  const s = event.data.object as Stripe.Checkout.Session;
  const row = await prisma.invoiceCheckout.findUnique({ where: { sessionId: s.id }, include: { invoice: true } });
  if (!row) return done("ignored"); // not one of ours (e.g. the retail store's Stripe account events)

  if (event.type === "checkout.session.expired") {
    await prisma.invoiceCheckout.updateMany({ where: { id: row.id, status: "OPEN" }, data: { status: "EXPIRED" } });
    return done("expired");
  }
  const consistent =
    s.livemode === false && row.livemode === false && s.mode === "payment" && s.payment_status === "paid" &&
    s.metadata?.app === "hittica-partners" && s.metadata.invoiceId === row.invoiceId && s.metadata.ventureId === row.ventureId &&
    s.client_reference_id === row.invoiceId && s.amount_total === row.amountCents && (s.currency ?? "").toUpperCase() === row.currency;
  if (!consistent) {
    await audit(prisma, { actor: "SYSTEM", ventureId: row.ventureId, action: "invoice.checkout_rejected", entityType: "Invoice", entityId: row.invoiceId, meta: { sessionId: s.id, status: s.payment_status } });
    return done("rejected");
  }
  try {
    // Idempotent on the session id: a replay (or a second event type for the same session) returns the original payment.
    await recordPayment(SYSTEM_FINANCE, row.invoiceId, { amountCents: row.amountCents, currency: row.currency, method: "TEST", reference: `stripe_test:${s.id}`, idempotencyKey: `stripe-${s.id}` });
  } catch (e) {
    if (e instanceof PortalError && e.status < 500) {
      await prisma.invoiceCheckout.update({ where: { id: row.id }, data: { status: "NEEDS_REVIEW" } });
      await audit(prisma, { actor: "SYSTEM", ventureId: row.ventureId, action: "invoice.checkout_needs_review", entityType: "Invoice", entityId: row.invoiceId, meta: { sessionId: s.id, reason: e.message } });
      return done("needs_review");
    }
    await prisma.stripeEvent.delete({ where: { id: event.id } }); // let Stripe retry
    throw e;
  }
  await prisma.invoiceCheckout.update({ where: { id: row.id }, data: { status: "COMPLETE", completedAt: new Date() } });
  return done("paid");
}
