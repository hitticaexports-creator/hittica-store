import "server-only";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, notFound, requireAccess, type Actor } from "@/lib/portal/core";
import { recordPayment } from "@/lib/portal/finance";
import { getStripe } from "@/lib/payments/stripe";

/*
 * Founder invoice payment by Stripe Checkout, TEST MODE ONLY in this build.
 *
 * Gate (all must hold): PARTNERS_STRIPE_CHECKOUT=1; STRIPE_SECRET_KEY is a *test* key (sk_test_…; a live key disables the
 * feature); STRIPE_PARTNERS_WEBHOOK_SECRET is set (a payment is only reconciled by the signed webhook; the success redirect
 * never marks anything paid); and PARTNERS_CHECKOUT_RETURN_BASE names a trusted LOCAL or SANDBOX Partners URL. There is no
 * default: a development session can never be sent back to the live origin (hittica.store / hittica.com are refused).
 * Only demo invoices can be paid this way; the settled payment is method TEST, which never opens a venture.
 *
 * Stripe semantics (stripe-node / API docs): checkout.sessions.create(params, { idempotencyKey }): reusing a key with
 * DIFFERENT parameters is an error, so every parameter, including expires_at, is persisted on a claimed attempt row first and
 * every retry replays exactly that payload. A Session carries our metadata + client_reference_id back on
 * checkout.session.completed; the event is verified with webhooks.constructEvent(rawBody, signature, secret);
 * payment_status === "paid" is settled money (async methods arrive as checkout.session.async_payment_succeeded);
 * checkout.sessions.expire(id) closes an open Session, checkout.sessions.retrieve(id) reads its current state.
 *
 * BEFORE ANY LIVE MODE: superseded sessions are expired remotely (below) and stale OPEN sessions can be reconciled
 * (reconcileOpenCheckouts, not scheduled yet); a live key is still refused by the gate.
 */
export const CHECKOUT_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"] as const; // all two-decimal currencies
const SYSTEM_FINANCE: Actor = { id: "system:stripe-webhook", role: "FINANCE" };
const SESSION_MINUTES = 60;
const STALE_EVENT_MS = 60_000;
const LIVE_HOSTS = new Set(["hittica.store", "www.hittica.store", "hittica.com", "www.hittica.com"]);

/** The trusted return base, or null when unset / unsafe (live origin, plain http on a public host, credentials in the URL). */
export function returnBase(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.PARTNERS_CHECKOUT_RETURN_BASE?.trim();
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.username || u.password || u.search || u.hash) return null;
  const host = u.hostname.toLowerCase();
  if (LIVE_HOSTS.has(host)) return null;
  const local = host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
  if (u.protocol === "http:" ? !local : u.protocol !== "https:") return null;
  return u.origin;
}

export type Gate = { enabled: true } | { enabled: false; reason: string };
export function checkoutGate(env: Record<string, string | undefined> = process.env): Gate {
  if (env.PARTNERS_STRIPE_CHECKOUT !== "1") return { enabled: false, reason: "Card payment is not switched on." };
  const key = env.STRIPE_SECRET_KEY ?? "";
  if (!key.startsWith("sk_test_")) return { enabled: false, reason: key ? "Only Stripe test keys are accepted in this build." : "Stripe is not configured." };
  if (!env.STRIPE_PARTNERS_WEBHOOK_SECRET) return { enabled: false, reason: "The Stripe webhook secret is not configured." };
  if (!returnBase(env)) return { enabled: false, reason: "Set PARTNERS_CHECKOUT_RETURN_BASE to a local or sandbox Partners URL (never the live site)." };
  return { enabled: true };
}

type StripeLike = Pick<Stripe, "checkout" | "webhooks">;
const isUnique = (e: unknown) => (e as { code?: string })?.code === "P2002";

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

  const now = Date.now();
  const live = await prisma.invoiceCheckout.findMany({ where: { invoiceId, status: { in: ["OPEN", "PENDING"] } }, orderBy: { attempt: "desc" } });
  // 1. A usable open session for this exact balance: hand it back (double click, second tab).
  const open = live.find((r) => r.status === "OPEN" && r.amountCents === amount && r.currency === inv.currency && r.url && (r.expiresAt?.getTime() ?? 0) > now + 5 * 60_000);
  if (open?.url) return { url: open.url, reused: true };

  // 2. Resume a claimed attempt for this balance (a concurrent request, or one that crashed before Stripe answered), else claim a new one.
  let claim = live.find((r) => r.status === "PENDING" && r.amountCents === amount && r.currency === inv.currency && (r.expiresAt?.getTime() ?? 0) > now + 5 * 60_000);
  if (!claim) {
    const stale = live;
    const attempt = ((await prisma.invoiceCheckout.aggregate({ where: { invoiceId }, _max: { attempt: true } }))._max.attempt ?? 0) + 1;
    try {
      claim = await prisma.invoiceCheckout.create({ data: { invoiceId, ventureId: inv.ventureId, sessionId: `pending:${invoiceId}:${attempt}`, amountCents: amount, currency: inv.currency, status: "PENDING", attempt, expiresAt: new Date(now + SESSION_MINUTES * 60_000) } });
    } catch (e) {
      if (!isUnique(e)) throw e;
      claim = await prisma.invoiceCheckout.findFirst({ where: { invoiceId, status: "PENDING", amountCents: amount }, orderBy: { attempt: "desc" } }) ?? undefined; // a concurrent request won the claim
      if (!claim) throw new PortalError("Another payment attempt is being set up. Try again in a moment.", 409);
    }
    // Anything this attempt supersedes (a different balance) is closed locally and, if it reached Stripe, expired remotely.
    for (const r of stale) {
      if (r.id === claim.id) continue;
      await prisma.invoiceCheckout.updateMany({ where: { id: r.id, status: { in: ["OPEN", "PENDING"] } }, data: { status: "EXPIRED" } });
      if (r.status === "OPEN" && !r.sessionId.startsWith("pending:")) await stripe.checkout.sessions.expire(r.sessionId).catch((e: unknown) => console.error("[partners] could not expire superseded session", r.sessionId, e instanceof Error ? e.message : "error"));
    }
  }

  const base = returnBase()!;
  // The payload is a pure function of the persisted claim: concurrent or repeated calls send identical parameters under one key.
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      client_reference_id: inv.id,
      line_items: [{ quantity: 1, price_data: { currency: claim.currency.toLowerCase(), unit_amount: claim.amountCents, product_data: { name: `Hittica Partners invoice ${inv.number}` } } }],
      metadata: { app: "hittica-partners", invoiceId: inv.id, ventureId: inv.ventureId, invoiceNumber: inv.number },
      payment_intent_data: { metadata: { app: "hittica-partners", invoiceId: inv.id, ventureId: inv.ventureId } },
      success_url: `${base}/portal/billing?card=return`,
      cancel_url: `${base}/portal/billing?card=cancelled`,
      expires_at: Math.floor(claim.expiresAt!.getTime() / 1000),
    },
    { idempotencyKey: `partners-inv-${inv.id}-${claim.amountCents}-${claim.attempt}` },
  );
  if (!session.url || session.livemode) {
    await prisma.invoiceCheckout.updateMany({ where: { id: claim.id, status: "PENDING" }, data: { status: "EXPIRED" } });
    throw new PortalError("Stripe did not return a test checkout page.", 502);
  }
  // Idempotent: whoever gets here first promotes the claim; the same Session id from a replay is a no-op.
  await prisma.$transaction(async (tx) => {
    const r = await tx.invoiceCheckout.updateMany({ where: { id: claim.id, status: "PENDING" }, data: { sessionId: session.id, url: session.url, status: "OPEN", livemode: false } });
    if (r.count === 1) await audit(tx, { actor, ventureId: inv.ventureId, action: "invoice.checkout_started", entityType: "Invoice", entityId: inv.id, meta: { amount: claim.amountCents, currency: claim.currency, attempt: claim.attempt } });
  });
  return { url: session.url, reused: false };
}

export type EventOutcome = "paid" | "duplicate" | "expired" | "ignored" | "rejected" | "needs_review" | "retry";
const TERMINAL = ["paid", "rejected", "needs_review", "expired", "ignored"];

/**
 * Applies a signature-verified Stripe event. At-least-once safe:
 *  - the event row is claimed atomically; only a genuine unique-constraint conflict means "already seen";
 *  - a terminal outcome means done; "received" older than a minute (a crash or failed final write) and "failed" are taken over
 *    and reprocessed, a fresh "received" is in flight elsewhere ("retry": the route answers 503 so Stripe redelivers);
 *  - the money write is idempotent (payment key = session id), so reprocessing can never double-record;
 *  - a Hittica session we have no row for yet (the event beat our own write) is "retry"; a session that is not ours is ignored.
 */
export async function applyStripeEvent(event: Stripe.Event): Promise<EventOutcome> {
  const handled = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.expired"];
  if (!handled.includes(event.type)) return "ignored";
  try {
    await prisma.stripeEvent.create({ data: { id: event.id, type: event.type, outcome: "received" } });
  } catch (e) {
    if (!isUnique(e)) throw e; // a database fault is NOT a duplicate: let the delivery fail and be retried
    const prior = await prisma.stripeEvent.findUnique({ where: { id: event.id } });
    if (prior && TERMINAL.includes(prior.outcome)) return "duplicate";
    const took = await prisma.stripeEvent.updateMany({
      where: { id: event.id, OR: [{ outcome: "failed" }, { outcome: "received", receivedAt: { lt: new Date(Date.now() - STALE_EVENT_MS) } }] },
      data: { outcome: "received", receivedAt: new Date() },
    });
    if (took.count !== 1) return "retry";
  }
  const done = async (outcome: EventOutcome) => { await prisma.stripeEvent.update({ where: { id: event.id }, data: { outcome } }); return outcome; };
  try {
    return await handleEvent(event, done);
  } catch (e) {
    await prisma.stripeEvent.updateMany({ where: { id: event.id, outcome: "received" }, data: { outcome: "failed" } }).catch(() => undefined);
    throw e;
  }
}

async function handleEvent(event: Stripe.Event, done: (o: EventOutcome) => Promise<EventOutcome>): Promise<EventOutcome> {
  const s = event.data.object as Stripe.Checkout.Session;
  const row = await prisma.invoiceCheckout.findUnique({ where: { sessionId: s.id } });
  if (!row) {
    if (s.metadata?.app === "hittica-partners") {
      // Ours, but the row is not linked yet (event raced our own write): never swallow it.
      await prisma.stripeEvent.update({ where: { id: event.id }, data: { outcome: "failed" } });
      return "retry";
    }
    return done("ignored"); // a true external event (e.g. the retail store's Stripe account)
  }
  if (event.type === "checkout.session.expired") {
    await prisma.invoiceCheckout.updateMany({ where: { id: row.id, status: { in: ["OPEN", "PENDING"] } }, data: { status: "EXPIRED" } });
    return done("expired");
  }
  return done(await settle(s, row));
}

type Row = NonNullable<Awaited<ReturnType<typeof prisma.invoiceCheckout.findUnique>>>;
const consistent = (s: Stripe.Checkout.Session, row: Row) =>
  s.livemode === false && row.livemode === false && s.mode === "payment" && s.payment_status === "paid" &&
  s.metadata?.app === "hittica-partners" && s.metadata.invoiceId === row.invoiceId && s.metadata.ventureId === row.ventureId &&
  s.client_reference_id === row.invoiceId && s.amount_total === row.amountCents && (s.currency ?? "").toUpperCase() === row.currency;

/** Records the payment for a verified-consistent paid session. Returns "paid", "rejected" or "needs_review". Idempotent. */
async function settle(s: Stripe.Checkout.Session, row: Row): Promise<"paid" | "rejected" | "needs_review"> {
  if (!consistent(s, row)) {
    await audit(prisma, { actor: "SYSTEM", ventureId: row.ventureId, action: "invoice.checkout_rejected", entityType: "Invoice", entityId: row.invoiceId, meta: { sessionId: s.id, status: s.payment_status } });
    return "rejected";
  }
  try {
    await recordPayment(SYSTEM_FINANCE, row.invoiceId, { amountCents: row.amountCents, currency: row.currency, method: "TEST", reference: `stripe_test:${s.id}`, idempotencyKey: `stripe-${s.id}` });
  } catch (e) {
    if (e instanceof PortalError && e.status < 500) {
      await prisma.invoiceCheckout.update({ where: { id: row.id }, data: { status: "NEEDS_REVIEW" } });
      await audit(prisma, { actor: "SYSTEM", ventureId: row.ventureId, action: "invoice.checkout_needs_review", entityType: "Invoice", entityId: row.invoiceId, meta: { sessionId: s.id, reason: e.message } });
      return "needs_review";
    }
    throw e;
  }
  await prisma.invoiceCheckout.updateMany({ where: { id: row.id, status: { not: "COMPLETE" } }, data: { status: "COMPLETE", completedAt: new Date() } });
  return "paid";
}

/**
 * Reconciles sessions that are still OPEN after their time: asks Stripe for the current state and applies the same
 * consistency rules as the webhook (a missed or failed webhook can never leave a paid session unrecorded). Not scheduled in
 * this build; required before any live mode.
 */
export async function reconcileOpenCheckouts(stripe: Pick<Stripe, "checkout">, olderThanMs = 10 * 60_000) {
  const rows = await prisma.invoiceCheckout.findMany({ where: { status: "OPEN", createdAt: { lt: new Date(Date.now() - olderThanMs) } }, take: 50 });
  const out = { checked: rows.length, paid: 0, expired: 0, open: 0, other: 0 };
  for (const row of rows) {
    const s = await stripe.checkout.sessions.retrieve(row.sessionId);
    if (s.status === "complete" && s.payment_status === "paid") { const r = await settle(s, row); out[r === "paid" ? "paid" : "other"]++; }
    else if (s.status === "expired") { await prisma.invoiceCheckout.updateMany({ where: { id: row.id, status: "OPEN" }, data: { status: "EXPIRED" } }); out.expired++; }
    else out.open++;
  }
  return out;
}
