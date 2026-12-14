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
process.env.PARTNERS_CHECKOUT_RETURN_BASE = "http://partners.localhost:3100";

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, C: any, F: any, route: any;
const signer = new Stripe("sk_test_local_only_not_a_real_key");
const admin = { id: "a", role: "ADMIN" };
const calls: { params: any; opts: any }[] = [];
let live = false;
const expired: string[] = [];
const mock = { checkout: { sessions: { expire: async (id: string) => { expired.push(id); return {}; }, create: async (params: any, opts: any) => { calls.push({ params, opts }); const n = calls.filter((c) => c.opts.idempotencyKey === opts.idempotencyKey).length; void n; return { id: `cs_test_${calls.length}_${opts.idempotencyKey.length}`, url: `https://checkout.stripe.com/c/pay/cs_test_${calls.length}`, livemode: live }; } } }, webhooks: signer.webhooks } as any;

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
  assert.equal(C.checkoutGate({ PARTNERS_STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_PARTNERS_WEBHOOK_SECRET: "x" }).enabled, false); // no return URL configured
  const ok = { PARTNERS_STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_PARTNERS_WEBHOOK_SECRET: "x" };
  for (const bad of ["https://hittica.store", "https://www.hittica.store", "https://hittica.com", "http://example.com", "https://user:pw@sandbox.example.com", "ftp://localhost", "not a url", "https://sandbox.example.com/?q=1"]) assert.equal(C.checkoutGate({ ...ok, PARTNERS_CHECKOUT_RETURN_BASE: bad }).enabled, false, bad);
  for (const good of ["http://localhost:3100", "http://partners.localhost:3100", "http://127.0.0.1:3000", "https://partners-sandbox.example.com"]) assert.equal(C.checkoutGate({ ...ok, PARTNERS_CHECKOUT_RETURN_BASE: good }).enabled, true, good);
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
  assert.equal((await P.invoiceCheckout.findFirstOrThrow({ where: { url: r1.url } })).status, "OPEN");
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
  assert.equal((await hook(event("evt_unknown", "checkout.session.completed", paidSession("cs_test_not_ours", full)))).status, 503); // ours by metadata, row not linked: retryable, never swallowed
  assert.equal((await hook(event("evt_foreign", "checkout.session.completed", paidSession("cs_test_foreign", full, { metadata: { order: "x" } })))).body.outcome, "ignored"); // a true external event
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

test("attempt claims: concurrent starts send ONE identical payload under one key; stale rows are expired remotely", async () => {
  const inv = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Claim", quantity: 1, unitCents: 30_000 }], isDemo: true });
  await F.issueInvoice(admin, inv.id);
  const before = calls.length;
  const slow = { ...mock, checkout: { sessions: { ...mock.checkout.sessions, create: async (a: any, b: any) => { await new Promise((r) => setTimeout(r, 40)); return mock.checkout.sessions.create(a, b); } } } };
  const results = await Promise.all([C.startInvoiceCheckout(fA, inv.id, slow), C.startInvoiceCheckout(fA, inv.id, slow), C.startInvoiceCheckout(fA, inv.id, slow)]);
  const made = calls.slice(before);
  assert.ok(made.length >= 1);
  assert.equal(new Set(made.map((c) => c.opts.idempotencyKey)).size, 1, "one key");
  assert.equal(new Set(made.map((c) => JSON.stringify(c.params))).size, 1, "identical payload (incl. expires_at) for that key");
  assert.equal(new Set(results.map((r) => r.url)).size >= 1, true);
  const rows = await P.invoiceCheckout.findMany({ where: { invoiceId: inv.id } });
  assert.equal(rows.length, 1); assert.equal(rows[0].status, "OPEN"); assert.ok(rows[0].expiresAt && rows[0].attempt === 1);
  assert.equal(made[0].params.expires_at, Math.floor(rows[0].expiresAt.getTime() / 1000));
  // crash recovery: a claimed-but-unconfirmed attempt is resumed with the same persisted payload and key
  await P.invoiceCheckout.update({ where: { id: rows[0].id }, data: { status: "PENDING", sessionId: `pending:${inv.id}:1`, url: null } });
  const b2 = calls.length; await C.startInvoiceCheckout(fA, inv.id, mock);
  assert.equal(calls[b2].opts.idempotencyKey, made[0].opts.idempotencyKey); assert.equal(JSON.stringify(calls[b2].params), JSON.stringify(made[0].params));
  assert.equal((await P.invoiceCheckout.findMany({ where: { invoiceId: inv.id } })).length, 1);
  // a changed balance supersedes the old session: new attempt, old one expired at Stripe
  const open = await P.invoiceCheckout.findFirstOrThrow({ where: { invoiceId: inv.id } });
  await F.recordPayment(admin, inv.id, { amountCents: 10_000, currency: "USD", method: "TEST", reference: "x", idempotencyKey: "claim-pay-000000001" });
  await C.startInvoiceCheckout(fA, inv.id, mock);
  assert.ok(expired.includes(open.sessionId)); assert.equal((await P.invoiceCheckout.findUniqueOrThrow({ where: { id: open.id } })).status, "EXPIRED");
  const fresh = await P.invoiceCheckout.findFirstOrThrow({ where: { invoiceId: inv.id, status: "OPEN" } });
  assert.deepEqual([fresh.attempt, fresh.amountCents], [2, 20_000]);
});

test("webhook interleave: duplicate delivery, transient failures after 'received', session-before-row all end with exactly one payment", async () => {
  const inv = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Interleave", quantity: 1, unitCents: 12_000 }], isDemo: true });
  await F.issueInvoice(admin, inv.id);
  const full = { ...inv, ventureId: vA.id };
  // (a) event arrives BEFORE the session row is linked (claim still PENDING): retryable, then succeeds once linked
  const claimed = await P.invoiceCheckout.create({ data: { invoiceId: inv.id, ventureId: vA.id, sessionId: "pending:x:1", amountCents: 12_000, currency: "USD", status: "PENDING", attempt: 1, expiresAt: new Date(Date.now() + 3_600_000) } });
  const sess = paidSession("cs_test_raced_1", full);
  assert.equal((await hook(event("evt_race", "checkout.session.completed", sess))).status, 503);
  assert.equal((await P.stripeEvent.findUnique({ where: { id: "evt_race" } })).outcome, "failed");
  await P.invoiceCheckout.update({ where: { id: claimed.id }, data: { sessionId: "cs_test_raced_1", status: "OPEN", url: "https://checkout.stripe.com/x" } });
  assert.equal((await hook(event("evt_race", "checkout.session.completed", sess))).body.outcome, "paid");
  assert.equal((await payments(inv.id)).length, 1);
  // (b) two simultaneous deliveries of one event: one processes, the other is a duplicate/retry; one payment
  const inv2 = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Twice", quantity: 1, unitCents: 7_000 }], isDemo: true });
  await F.issueInvoice(admin, inv2.id);
  await P.invoiceCheckout.create({ data: { invoiceId: inv2.id, ventureId: vA.id, sessionId: "cs_test_twice", amountCents: 7_000, currency: "USD", status: "OPEN", attempt: 1, url: "u", expiresAt: new Date(Date.now() + 3_600_000) } });
  const e2 = event("evt_twice", "checkout.session.completed", paidSession("cs_test_twice", { ...inv2, ventureId: vA.id }));
  const both = await Promise.all([hook(e2), hook(e2)]);
  assert.ok(both.some((r) => r.body.outcome === "paid"), JSON.stringify(both));
  assert.ok(both.every((r) => ["paid", "duplicate"].includes(r.body.outcome) || r.status === 503));
  assert.equal((await payments(inv2.id)).length, 1);
  // (c) transient DB failure on the final state write: delivery fails, a fresh 'received' is not stolen, a stale one is retaken; still one payment
  const inv3 = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Transient", quantity: 1, unitCents: 9_000 }], isDemo: true });
  await F.issueInvoice(admin, inv3.id);
  await P.invoiceCheckout.create({ data: { invoiceId: inv3.id, ventureId: vA.id, sessionId: "cs_test_transient", amountCents: 9_000, currency: "USD", status: "OPEN", attempt: 1, url: "u", expiresAt: new Date(Date.now() + 3_600_000) } });
  const e3 = event("evt_transient", "checkout.session.completed", paidSession("cs_test_transient", { ...inv3, ventureId: vA.id }));
  const origUpdate = P.stripeEvent.update; let fail = true;
  P.stripeEvent.update = (...a: any[]) => { if (fail) { fail = false; return Promise.reject(new Error("transient db fault")); } return origUpdate.apply(P.stripeEvent, a); };
  try { assert.equal((await hook(e3)).status, 500); } finally { P.stripeEvent.update = origUpdate; }
  assert.equal((await payments(inv3.id)).length, 1, "money was written before the failing state write");
  assert.equal((await P.stripeEvent.findUnique({ where: { id: "evt_transient" } })).outcome, "failed");
  assert.equal((await hook(e3)).body.outcome, "paid"); // 'failed' is retaken immediately
  assert.equal((await payments(inv3.id)).length, 1, "idempotent ledger: no second payment");
  // (d) a crash that left 'received': fresh = not stolen (503), stale = retaken
  await P.stripeEvent.create({ data: { id: "evt_crash", type: "checkout.session.completed", outcome: "received" } });
  const e4 = event("evt_crash", "checkout.session.completed", paidSession("cs_test_transient", { ...inv3, ventureId: vA.id }));
  assert.equal((await hook(e4)).status, 503);
  await P.stripeEvent.update({ where: { id: "evt_crash" }, data: { receivedAt: new Date(Date.now() - 120_000) } });
  assert.equal((await hook(e4)).body.outcome, "paid"); assert.equal((await payments(inv3.id)).length, 1);
  // (e) a genuine database fault on the very first insert is NOT treated as a duplicate
  const origCreate = P.stripeEvent.create; P.stripeEvent.create = () => Promise.reject(new Error("db down"));
  try { assert.equal((await hook(event("evt_dbdown", "checkout.session.completed", sess))).status, 500); } finally { P.stripeEvent.create = origCreate; }
  assert.equal(await P.stripeEvent.findUnique({ where: { id: "evt_dbdown" } }), null);
});

test("reconcile: an OPEN session whose webhook never arrived is settled from Stripe's own state; expired ones are closed", async () => {
  const mk = async (cents: number, sessionId: string) => { const i = await F.createInvoice(admin, vA.id, { kind: "OTHER", lines: [{ description: "Rec", quantity: 1, unitCents: cents }], isDemo: true }); await F.issueInvoice(admin, i.id); await P.invoiceCheckout.create({ data: { invoiceId: i.id, ventureId: vA.id, sessionId, amountCents: cents, currency: "USD", status: "OPEN", attempt: 1, url: "u", createdAt: new Date(Date.now() - 3_600_000), expiresAt: new Date(Date.now() - 60_000) } }); return { ...i, ventureId: vA.id }; };
  const paid = await mk(5_500, "cs_test_rec_paid"); await mk(6_500, "cs_test_rec_gone");
  const stripe = { checkout: { sessions: { retrieve: async (id: string) => id === "cs_test_rec_paid" ? { ...paidSession(id, paid), status: "complete" } : id === "cs_test_rec_gone" ? { id, status: "expired" } : { id, status: "open" } } } } as any;
  const r = await C.reconcileOpenCheckouts(stripe);
  assert.equal(r.paid, 1); assert.equal(r.expired, 1);
  assert.equal((await payments(paid.id)).length, 1); assert.equal((await P.invoiceCheckout.findUniqueOrThrow({ where: { sessionId: "cs_test_rec_gone" } })).status, "EXPIRED");
  assert.equal((await C.reconcileOpenCheckouts(stripe)).checked, 0); // nothing left OPEN
});
