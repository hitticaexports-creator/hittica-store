/* Founder invoice card payment (Stripe Checkout, TEST mode): gate, binding, idempotency, signed webhook, dedupe. No network, no card data. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Stripe from "stripe";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-stripe-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;
const SECRET = "whsec_test_local_only";
process.env.PARTNERS_STRIPE_CHECKOUT = "1";
process.env.STRIPE_SECRET_KEY = "sk_test_local_only_not_a_real_key";
process.env.STRIPE_PARTNERS_WEBHOOK_SECRET = SECRET;
process.env.PARTNERS_SITE_URL = "http://partners.localhost:3100";

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, C: any, F: any, route: any;
const signer = new Stripe("sk_test_local_only_not_a_real_key");
const admin = { id: "a", role: "ADMIN" };
const calls: { params: any; opts: any }[] = [];
let live = false;
const mock = { checkout: { sessions: { create: async (params: any, opts: any) => { calls.push({ params, opts }); const n = calls.filter((c) => c.opts.idempotencyKey === opts.idempotencyKey).length; void n; return { id: `cs_test_${calls.length}_${opts.idempotencyKey.length}`, url: `https://checkout.stripe.com/c/pay/cs_test_${calls.length}`, livemode: live }; } } }, webhooks: signer.webhooks } as any;

let fA: any, fB: any, vA: any, vB: any, invA: any, invReal: any;
before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma; C = await import("@/lib/payments/invoice-checkout"); F = await import("@/lib/portal/finance");
  route = await import("@/app/api/partners/stripe/webhook/route");
  const mk = async (k: string, demo: boolean) => { const u = await P.user.create({ data: { email: `${k}@example.test`, role: "FOUNDER", passwordHash: "x" } }); const v = await P.venture.create({ data: { name: `V${k}`, isDemo: demo } }); await P.ventureMember.create({ data: { ventureId: v.id, userId: u.id } }); return [{ id: u.id, role: "FOUNDER" }, v]; };
  [fA, vA] = await mk("a", true); [fB, vB] = await mk("b", false);
  const inv = await F.createInvoice(admin, vA.id, { kind: "ONBOARDING", lines: [{ description: "Launch fee", quantity: 1, unitCents: 99_900 }], isDemo: true });
  invA = await F.issueInvoice(admin, inv.id).then(() => inv);
  const real = await F.createInvoice(admin, vB.id, { kind: "OTHER", lines: [{ description: "Real invoice", quantity: 1, unitCents: 5_000 }], isDemo: false });
  await F.issueInvoice(admin, real.id); invReal = real;
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* file lock */ } });

const event = (id: string, type: string, session: any) => ({ id, object: "event", type, data: { object: session } });
const hook = async (evt: any, secret = SECRET) => {
  const body = JSON.stringify(evt);
  const sig = signer.webhooks.generateTestHeaderString({ payload: body, secret });
  const res = await route.POST(new Request("http://x/api/partners/stripe/webhook", { method: "POST", headers: { "stripe-signature": sig }, body }));
  return { status: res.status, body: await res.json() };
};
const paidSession = (sessionId: string, inv: any, over: any = {}) => ({ id: sessionId, object: "checkout.session", mode: "payment", payment_status: "paid", livemode: false, client_reference_id: inv.id, amount_total: inv.totalCents, currency: "usd", metadata: { app: "hittica-partners", invoiceId: inv.id, ventureId: inv.ventureId, invoiceNumber: inv.number }, ...over });
const payments = (id: string) => P.payment.findMany({ where: { invoiceId: id } });

test("gate: needs the flag, a TEST key and the webhook secret", () => {
  assert.equal(C.checkoutGate({}).enabled, false);
  assert.equal(C.checkoutGate({ PARTNERS_STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: "sk_live_abc", STRIPE_PARTNERS_WEBHOOK_SECRET: "x" }).enabled, false);
  assert.equal(C.checkoutGate({ PARTNERS_STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: "sk_test_abc" }).enabled, false);
  assert.equal(C.checkoutGate({ PARTNERS_STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_PARTNERS_WEBHOOK_SECRET: "x" }).enabled, true);
  assert.equal(C.checkoutGate().enabled, true);
});

test("create session: server amount + tenant binding, idempotent, founder/tenant/demo/livemode guards", async () => {
  const bad = (s: number) => (e: unknown) => (e as { status?: number }).status === s;
  await assert.rejects(() => C.startInvoiceCheckout(admin, invA.id, mock), bad(403)); // staff do not pay for founders
  await assert.rejects(() => C.startInvoiceCheckout(fB, invA.id, mock), bad(404)); // other tenant
  await assert.rejects(() => C.startInvoiceCheckout(fB, invReal.id, mock), bad(422)); // real (non-demo) invoice: test-only
  assert.equal(calls.length, 0);
  const r1 = await C.startInvoiceCheckout(fA, invA.id, mock);
  assert.match(r1.url, /^https:\/\/checkout\.stripe\.com\//);
  const p = calls[0].params;
  assert.equal(p.mode, "payment"); assert.equal(p.line_items[0].price_data.unit_amount, 99_900); assert.equal(p.line_items[0].price_data.currency, "usd");
  assert.deepEqual([p.metadata.app, p.metadata.invoiceId, p.metadata.ventureId], ["hittica-partners", invA.id, vA.id]);
  assert.equal(p.client_reference_id, invA.id); assert.ok(p.success_url.startsWith("http://partners.localhost:3100/portal/billing"));
  assert.ok(calls[0].opts.idempotencyKey.startsWith(`partners-inv-${invA.id}-99900-`));
  const r2 = await C.startInvoiceCheckout(fA, invA.id, mock); // double click: the same open session, no second Stripe call
  assert.equal(r2.url, r1.url); assert.equal(calls.length, 1);
  live = true; // a live-mode session coming back is refused
  await P.invoiceCheckout.updateMany({ data: { status: "EXPIRED" } });
  await assert.rejects(() => C.startInvoiceCheckout(fA, invA.id, mock), bad(502)); live = false;
  await P.invoiceCheckout.updateMany({ where: { url: r1.url }, data: { status: "OPEN" } });
});

test("webhook: signature required; a signed paid session records ONE TEST payment, never opens the venture; replays deduped", async () => {
  const row = await P.invoiceCheckout.findFirstOrThrow({ where: { invoiceId: invA.id } });
  const sess = paidSession(row.sessionId, { ...invA, ventureId: vA.id });
  const bad = await route.POST(new Request("http://x", { method: "POST", headers: { "stripe-signature": "t=1,v1=bad" }, body: JSON.stringify(event("evt_1", "checkout.session.completed", sess)) }));
  assert.equal(bad.status, 400);
  assert.equal((await route.POST(new Request("http://x", { method: "POST", body: "{}" }))).status, 400);
  assert.equal((await hook(event("evt_1", "checkout.session.completed", sess), "whsec_wrong")).status, 400);
  assert.equal((await payments(invA.id)).length, 0);
  assert.equal((await hook(event("evt_1", "checkout.session.completed", sess))).body.outcome, "paid");
  const [pay] = await payments(invA.id);
  assert.deepEqual([pay.method, pay.amountCents, pay.currency, pay.isDemo, pay.reference], ["TEST", 99_900, "USD", true, `stripe_test:${row.sessionId}`]);
  assert.equal((await P.invoice.findUnique({ where: { id: invA.id } })).status, "PAID");
  assert.equal((await P.venture.findUnique({ where: { id: vA.id } })).accessState, "ONBOARDING", "TEST must never open the portal");
  assert.equal((await hook(event("evt_1", "checkout.session.completed", sess))).body.outcome, "duplicate"); // same event
  assert.equal((await hook(event("evt_2", "checkout.session.async_payment_succeeded", sess))).body.outcome, "paid"); // other event, same session: idempotent
  assert.equal((await payments(invA.id)).length, 1);
  assert.equal((await P.invoiceCheckout.findUnique({ where: { id: row.id } })).status, "COMPLETE");
});

test("webhook: mismatched amount / metadata / unpaid / livemode / unknown session record nothing", async () => {
  const inv = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Extra", quantity: 1, unitCents: 20_000 }], isDemo: true });
  await F.issueInvoice(admin, inv.id);
  const mk = async () => { await P.invoiceCheckout.updateMany({ where: { invoiceId: inv.id }, data: { status: "EXPIRED" } }); const before = calls.length; await C.startInvoiceCheckout(fA, inv.id, mock); assert.equal(calls.length, before + 1); return P.invoiceCheckout.findFirstOrThrow({ where: { invoiceId: inv.id, status: "OPEN" } }); };
  const full = { ...inv, ventureId: vA.id };
  let n = 10;
  for (const over of [{ amount_total: 1 }, { currency: "eur" }, { payment_status: "unpaid" }, { livemode: true }, { client_reference_id: "other" }, { mode: "setup" }, { metadata: { app: "hittica-partners", invoiceId: "other", ventureId: vA.id } }, { metadata: { app: "someone-else", invoiceId: inv.id, ventureId: vA.id } }]) {
    const row = await mk();
    assert.equal((await hook(event(`evt_${n++}`, "checkout.session.completed", paidSession(row.sessionId, full, over)))).body.outcome, "rejected", JSON.stringify(over));
  }
  assert.equal((await hook(event("evt_unknown", "checkout.session.completed", paidSession("cs_test_not_ours", full)))).body.outcome, "ignored");
  assert.equal((await hook(event("evt_ping", "customer.created", {}))).body.outcome, "ignored");
  assert.equal((await payments(inv.id)).length, 0);
  // balance changed after the session was created (finance recorded a manual receipt): flagged for review, no overpayment
  const row = await mk();
  await F.recordPayment(admin, inv.id, { amountCents: 5_000, currency: "USD", method: "TEST", reference: "x", idempotencyKey: "pre-pay-0000000001" });
  assert.equal((await hook(event("evt_review", "checkout.session.completed", paidSession(row.sessionId, full)))).body.outcome, "needs_review");
  assert.equal((await payments(inv.id)).length, 1);
  assert.equal((await P.invoiceCheckout.findUnique({ where: { id: row.id } })).status, "NEEDS_REVIEW");
  assert.equal((await hook(event("evt_exp", "checkout.session.expired", paidSession(row.sessionId, full)))).body.outcome, "expired");
});

test("feature off: no session, webhook 503", async () => {
  delete process.env.PARTNERS_STRIPE_CHECKOUT;
  await assert.rejects(() => C.startInvoiceCheckout(fA, invA.id, mock), (e) => (e as { status?: number }).status === 503);
  assert.equal((await route.POST(new Request("http://x", { method: "POST", body: "{}" }))).status, 503);
  process.env.PARTNERS_STRIPE_CHECKOUT = "1";
});
