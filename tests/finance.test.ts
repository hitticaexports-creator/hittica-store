/* Partners Phase 3: invoices, payments, settlements, social calendar, analytics import, adapters. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-fin-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, F: any, SO: any, AN: any, O: any, AD: any, OB: any, V: any;
const staff = { id: "staff1", role: "ADMIN" };
const finance = { id: "fin1", role: "FINANCE" };
const catalogue = { id: "cat1", role: "CATALOGUE_STAFF" };
const T: Record<string, any> = {};
const status = (n: number) => (e: unknown) => (e as { status?: number }).status === n;
const denied = (e: unknown) => [403, 404].includes((e as { status?: number }).status ?? 0);

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma;
  F = await import("@/lib/portal/finance");
  SO = await import("@/lib/portal/social");
  AN = await import("@/lib/portal/analytics");
  O = await import("@/lib/portal/orders");
  AD = await import("@/lib/integrations/adapters");
  OB = await import("@/lib/portal/onboarding");
  V = await import("@/lib/portal/ventures");
  for (const k of ["A", "B"]) {
    const user = await P.user.create({ data: { email: `${k.toLowerCase()}@fin.test`, role: "FOUNDER", passwordHash: "x" } });
    const venture = await P.venture.create({ data: { name: `Venture ${k}`, isDemo: true, accessState: "ACTIVE" } });
    await P.ventureMember.create({ data: { ventureId: venture.id, userId: user.id } });
    T[k] = { actor: { id: user.id, role: "FOUNDER" }, venture };
    await O.adjustStock(staff, venture.id, { sku: "BELT-1", name: "Belt", delta: 50 });
  }
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows file lock */ } });

const invoice = async (k = "A", unit = 10000, qty = 3) => {
  const inv = await F.createInvoice(finance, T[k].venture.id, { lines: [{ description: "Launch fee", quantity: qty, unitCents: unit }] });
  await F.issueInvoice(finance, inv.id);
  return inv;
};
const pay = (id: string, amountCents: number, key: string, currency = "USD") => F.recordPayment(finance, id, { amountCents, currency, method: "TEST", idempotencyKey: key });

test("finance-only: founders, catalogue staff and other tenants cannot mutate or read what they shouldn't", async () => {
  await assert.rejects(() => F.createInvoice(T.A.actor, T.A.venture.id, { lines: [{ description: "x1", quantity: 1, unitCents: 100 }] }), status(403));
  await assert.rejects(() => F.createInvoice(catalogue, T.A.venture.id, { lines: [{ description: "x1", quantity: 1, unitCents: 100 }] }), status(403));
  const inv = await invoice("A");
  await assert.rejects(() => F.recordPayment(T.A.actor, inv.id, { amountCents: 100, currency: "USD", method: "TEST", idempotencyKey: "founder-key-000001" }), status(403));
  await assert.rejects(() => F.prepareSettlement(T.A.actor, T.A.venture.id, { period: "2026-11", costs: [] }), status(403));
  await assert.rejects(() => F.signOffSettlement(T.A.actor, "x"), status(403));
  // reads: own venture yes, other tenant / guest no
  assert.equal((await F.loadInvoices(T.A.actor, T.A.venture.id)).length >= 1, true);
  await assert.rejects(() => F.loadInvoices(T.B.actor, T.A.venture.id), denied);
  await assert.rejects(() => F.loadInvoices({ id: "g", role: "CUSTOMER" }, T.A.venture.id), denied);
  // founders never see drafts
  const draft = await F.createInvoice(finance, T.A.venture.id, { lines: [{ description: "Draft one", quantity: 1, unitCents: 500 }] });
  assert.equal((await F.loadInvoices(T.A.actor, T.A.venture.id)).some((i: any) => i.id === draft.id), false);
  const p = (await pay(inv.id, 5000, "receipt-key-000001")).payment;
  assert.equal((await F.loadReceipt(T.A.actor, p.id)).id, p.id);
  await assert.rejects(() => F.loadReceipt(T.B.actor, p.id), denied);
});

test("payments: idempotent replay, amount/currency checked on the server, state reconciles from the ledger", async () => {
  const inv = await invoice("B", 10000, 3); // 30000 due
  const a = await pay(inv.id, 10000, "idem-key-00000001");
  const b = await pay(inv.id, 10000, "idem-key-00000001"); // replay
  assert.equal(b.replayed, true); assert.equal(b.payment.id, a.payment.id); assert.equal(b.payment.receiptNumber, a.payment.receiptNumber);
  assert.equal(await P.payment.count({ where: { invoiceId: inv.id } }), 1);
  await assert.rejects(() => pay(inv.id, 9999, "idem-key-00000001"), status(409)); // same key, different amount
  await assert.rejects(() => pay(inv.id, 5000, "idem-key-00000002", "EUR"), status(422)); // currency mismatch
  await assert.rejects(() => pay(inv.id, 20001, "idem-key-00000003"), status(422)); // overpay
  assert.equal((await P.invoice.findUnique({ where: { id: inv.id } })).status, "PART_PAID");
  // concurrent identical retries create exactly one payment
  const [r1, r2] = await Promise.all([pay(inv.id, 20000, "idem-key-00000004"), pay(inv.id, 20000, "idem-key-00000004")]);
  assert.equal(r1.payment.id, r2.payment.id);
  const after = await P.invoice.findUnique({ where: { id: inv.id } });
  assert.equal(after.paidCents, 30000); assert.equal(after.status, "PAID");
  await assert.rejects(() => pay(inv.id, 100, "idem-key-00000005"), status(409)); // already paid
  // draft/void cannot take payments
  const d = await F.createInvoice(finance, T.B.venture.id, { lines: [{ description: "Draft pay", quantity: 1, unitCents: 500 }] });
  await assert.rejects(() => pay(d.id, 100, "idem-key-00000006"), status(409));
  // reconciliation heals drift: corrupt the stored state, then reconcile
  await P.invoice.update({ where: { id: inv.id }, data: { paidCents: 1, status: "ISSUED" } });
  const rec = await F.reconcileInvoices(finance, T.B.venture.id);
  assert.equal(rec.fixed.length, 1); assert.deepEqual(rec.fixed[0].now, { paid: 30000, status: "PAID" });
  assert.equal((await F.reconcileInvoices(finance, T.B.venture.id)).fixed.length, 0);
  // ledger is append-only; paid invoices can't be voided
  const pay0 = await P.payment.findFirst({ where: { invoiceId: inv.id } });
  await assert.rejects(() => P.payment.update({ where: { id: pay0.id }, data: { amountCents: 1 } }));
  await assert.rejects(() => P.payment.delete({ where: { id: pay0.id } }));
  await assert.rejects(() => F.voidInvoice(finance, inv.id), status(409));
});

test("settlement rule (pure): equal split, odd cent to reserve, losses carried forward", () => {
  const a = F.splitSettlement(79001, 0, 1000); // reserve 7900, rest 71101 → 35550 each, odd cent into reserve
  assert.deepEqual([a.reserveCents, a.founderCents, a.hitticaCents, a.distributableCents, a.lossCarriedForwardCents], [7901, 35550, 35550, 71100, 0]);
  assert.equal(a.founderCents + a.hitticaCents + a.reserveCents, 79001);
  assert.match(a.roundingNote, /reserve/);
  const loss = F.splitSettlement(-5000, 0, 1000);
  assert.deepEqual([loss.distributableCents, loss.founderCents, loss.hitticaCents, loss.reserveCents, loss.lossCarriedForwardCents], [0, 0, 0, 0, 5000]);
  assert.equal(F.splitSettlement(3000, 5000, 1000).lossCarriedForwardCents, 2000); // profit smaller than the carried loss
  assert.equal(F.splitSettlement(5000, 5000, 1000).distributableCents, 0);
  const after = F.splitSettlement(20000, 5000, 1000); // loss month then profit month
  assert.deepEqual([after.net, after.reserveCents, after.founderCents, after.hitticaCents], [15000, 1500, 6750, 6750]);
  for (let g = -200; g < 600; g++) for (const bps of [0, 1000, 1234, 5000]) {
    const x = F.splitSettlement(g * 37, 11, bps);
    if (x.net > 0) assert.equal(x.founderCents + x.hitticaCents + x.reserveCents, x.net);
    assert.equal(x.founderCents, x.hitticaCents); // never silently favour a party
  }
});

test("settlement (DB): cleared cash only, loss then profit month, chronological close, frozen rows, terms gate", async () => {
  const mo = (back: number) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 7); };
  const [m1, m2] = [mo(2), mo(1)];
  const venture = await P.venture.create({ data: { name: "Venture C", isDemo: true, accessState: "ACTIVE" } });
  const vid = venture.id;
  const entry = (kind: string, day: string, amt: number, extra: any = {}) => F.recordLedgerEntry(finance, vid, { kind, occurredOn: day, amountCents: amt, reference: "BANK-REF-1", label: `${kind} test`, ...extra });
  const ok = async (kind: string, day: string, amt: number, extra: any = {}) => { const e = await entry(kind, day, amt, extra); await F.confirmLedgerEntry(finance, e.id); return e; };

  // an approved, shipped order that has NOT been paid contributes nothing
  await P.stockItem.create({ data: { ventureId: vid, sku: "BELT-1", name: "Belt", onHand: 10 } });
  const order = await O.createCustomerOrder(staff, vid, { customer: "Unpaid", lines: [{ sku: "BELT-1", quantity: 2, unitCents: 50000 }], isDemo: true });
  await O.approveOrder(staff, order.id);
  const line = (await P.customerOrderLine.findFirst({ where: { orderId: order.id } })).id;
  await O.createShipment(staff, order.id, { carrier: "UPS", tracking: "TRK-C1", lines: [{ orderLineId: line, quantity: 2 }] });

  // terms gate
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period: m1 }), status(409));
  await assert.rejects(() => F.confirmSettlementTerms(finance, vid, { reserveBps: 1000, note: "Agreement dated today" }), status(403)); // admin only
  await assert.rejects(() => F.confirmSettlementTerms(staff, vid, { reserveBps: 9000, note: "Agreement dated today" }), status(400));
  await F.confirmSettlementTerms(staff, vid, { reserveBps: 1000, note: "Agreement ref DEMO-1" });

  // onboarding fee and inventory reimbursement are invoices: they never enter gross
  const onboarding = await F.createInvoice(finance, vid, { kind: "ONBOARDING", lines: [{ description: "Launch fee", quantity: 1, unitCents: 99900 }] });
  await F.issueInvoice(finance, onboarding.id);
  await F.recordPayment(finance, onboarding.id, { amountCents: 99900, currency: "USD", method: "MANUAL", reference: "BANK-ONB-1", idempotencyKey: "onb-pay-key-0001" });

  // month 1: a loss. Unconfirmed entries block sign-off; confirmed ones are permanent.
  await ok("RECEIPT", `${m1}-10`, 10000);
  await ok("COST", `${m1}-12`, 30000);
  const stray = await entry("RECEIPT", `${m1}-14`, 5000);
  const s1 = await F.prepareSettlement(finance, vid, { period: m1 });
  assert.deepEqual([s1.grossCents, s1.costsCents, s1.distributableCents, s1.lossCarriedForwardCents, s1.entryCount], [10000, 30000, 0, 20000, 2]);
  await assert.rejects(() => F.signOffSettlement(finance, s1.id), status(409)); // unconfirmed entry
  await F.deleteLedgerEntry(finance, stray.id);
  const confirmed = await P.ledgerEntry.findFirst({ where: { ventureId: vid, kind: "COST" } });
  await assert.rejects(() => P.ledgerEntry.update({ where: { id: confirmed.id }, data: { amountCents: 1 } }));
  await assert.rejects(() => P.ledgerEntry.delete({ where: { id: confirmed.id } }));
  await assert.rejects(() => F.deleteLedgerEntry(finance, confirmed.id), status(409));
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period: m2 }), status(409)); // chronological: m1 first
  await F.signOffSettlement(finance, s1.id);
  await assert.rejects(() => P.ledgerEntry.update({ where: { id: confirmed.id }, data: { confirmedAt: null } })); // frozen with the settlement
  await assert.rejects(() => entry("COST", `${m1}-20`, 100), status(409)); // closed month
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period: m1 }), status(409));
  await assert.rejects(() => F.confirmSettlementTerms(staff, vid, { reserveBps: 500, note: "Changing terms later" }), status(409));

  // month 2: profit; losses brought forward come off first; odd cent goes to the reserve
  const other = await O.createCustomerOrder(staff, T.A.venture.id, { customer: "Other tenant", lines: [{ sku: "BELT-1", quantity: 1, unitCents: 1000 }], isDemo: true });
  await assert.rejects(() => entry("RECEIPT", `${m2}-05`, 1000, { customerOrderId: other.id }), status(422)); // indirect id from another venture
  await ok("RECEIPT", `${m2}-05`, 40001, { taxCents: 1, customerOrderId: order.id }); // part-payment of the order
  await assert.rejects(() => entry("RECEIPT", `${m2}-06`, 70000, { customerOrderId: order.id }), status(422)); // over-collection
  await ok("REFUND", `${m2}-08`, 2000);
  await ok("COST", `${m2}-09`, 2999);
  const s2 = await F.prepareSettlement(finance, vid, { period: m2 });
  assert.deepEqual([s2.grossCents, s2.refundsCents, s2.costsCents, s2.lossBroughtForwardCents, s2.reserveCents, s2.distributableCents, s2.founderCents, s2.hitticaCents, s2.lossCarriedForwardCents], [40000, 2000, 2999, 20000, 1501, 13500, 6750, 6750, 0]);
  assert.equal(s2.founderCents + s2.hitticaCents + s2.reserveCents, 40000 - 2000 - 2999 - 20000);
  await ok("COST", `${m2}-20`, 1); // inputs change after the draft was calculated
  await assert.rejects(() => F.signOffSettlement(finance, s2.id), status(409));
  const s2b = await F.prepareSettlement(finance, vid, { period: m2 });
  assert.deepEqual([s2b.costsCents, s2b.reserveCents, s2b.founderCents, s2b.hitticaCents], [3000, 1500, 6750, 6750]);
  await F.signOffSettlement(finance, s2b.id);
  await assert.rejects(() => F.signOffSettlement(finance, s2b.id), status(409));
  await assert.rejects(() => P.settlement.update({ where: { id: s2b.id }, data: { founderCents: 1 } }));
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period: `${new Date().getUTCFullYear() + 1}-01` }), status(400)); // future month
  assert.equal(F.PAYOUTS_ENABLED, false);
});

test("social calendar: staff draft → founder approves in own tenant only; nothing auto-posts", async () => {
  const vid = T.A.venture.id;
  const p = await SO.createPost(staff, vid, { channel: "instagram", caption: "New cognac belt drops Friday", scheduledFor: "2026-12-20T10:00:00Z" });
  await assert.rejects(() => SO.createPost(T.A.actor, vid, { channel: "instagram", caption: "nope nope", scheduledFor: "2026-12-20T10:00:00Z" }), status(403));
  await assert.rejects(() => SO.decidePost(T.A.actor, p.id, "APPROVED"), status(409)); // still a draft
  await assert.rejects(() => SO.markPosted(staff, p.id), status(409));
  await SO.submitPost(staff, p.id);
  await assert.rejects(() => SO.decidePost(T.B.actor, p.id, "APPROVED"), denied);
  await assert.rejects(() => SO.decidePost(staff, p.id, "APPROVED"), denied); // staff cannot approve for the founder
  await assert.rejects(() => SO.decidePost(T.A.actor, p.id, "CHANGES_REQUESTED", ""), status(400));
  await SO.decidePost(T.A.actor, p.id, "CHANGES_REQUESTED", "Mention free shipping");
  await SO.editPost(staff, p.id, { caption: "New cognac belt drops Friday. Free shipping.", scheduledFor: "2026-12-20T10:00:00Z" });
  await SO.submitPost(staff, p.id);
  await SO.decidePost(T.A.actor, p.id, "APPROVED");
  await SO.markPosted(staff, p.id);
  assert.equal((await P.socialPost.findUnique({ where: { id: p.id } })).status, "POSTED");
  assert.equal((await SO.loadCalendar(T.A.actor, vid, { month: "2026-12", channel: "instagram" })).length, 1);
  assert.equal((await SO.loadCalendar(T.A.actor, vid, { month: "2026-11" })).length, 0);
  await assert.rejects(() => SO.loadCalendar(T.B.actor, vid), denied);
});

test("analytics: CSV/manual validated all-or-nothing, filters, source badge, tenant scoped", async () => {
  const vid = T.A.venture.id;
  const good = "date,channel,orders,revenue\n2026-12-01,website,3,\"1,250.50\"\n2026-12-02,website,2,300\n2026-12-02,instagram,1,95.5\n";
  const r = await AN.importMetrics(T.A.actor, vid, "SALES", "CSV", { csv: good, fileName: "dec.csv" });
  assert.equal(r.ok, true); assert.equal(r.rows, 3);
  const all = await AN.loadAnalytics(T.A.actor, vid, { kind: "SALES" });
  assert.equal(all.totals.orders, 6); assert.equal(all.totals.revenue_cents, 125050 + 30000 + 9550);
  assert.deepEqual(all.channels, ["instagram", "website"]);
  assert.equal(all.source.label, "CSV import");
  const f = await AN.loadAnalytics(T.A.actor, vid, { kind: "SALES", channel: "website", from: "2026-12-02", to: "2026-12-02" });
  assert.equal(f.totals.orders, 2);
  // invalid file: nothing stored, every problem has a row number
  const before = await P.metricPoint.count();
  const bad = await AN.importMetrics(T.A.actor, vid, "ADS", "CSV", { csv: "date,channel,spend,impressions,clicks\n2026-12-01,meta,10.00,100,5\n2026-13-40,meta,1,1,1\n2026-12-01,meta,2,3,4\n2026-12-03,meta,-1,10,1\n2026-12-04,meta,1,10,11\n2999-01-01,meta,1,1,1\n" });
  assert.equal(bad.ok, false); assert.equal(bad.total, 5); assert.deepEqual(bad.errors.map((e: any) => e.row), [3, 4, 5, 6, 7]);
  assert.equal(await P.metricPoint.count(), before);
  assert.equal((await AN.importMetrics(T.A.actor, vid, "ADS", "CSV", { csv: "date,channel,spend\n2026-12-01,meta,1" })).ok, false); // missing columns
  assert.equal((await AN.importMetrics(T.A.actor, vid, "SOCIAL", "CSV", { csv: `date,channel,followers,reach,engagements\n${"2026-12-01,instagram,1,1,1\n".repeat(2)}` })).ok, false); // duplicate day/channel
  // manual entry + supersede
  const m = await AN.importMetrics(T.A.actor, vid, "SOCIAL", "MANUAL", { records: [{ date: "2026-12-05", channel: "instagram", followers: "120", reach: "900", engagements: "45" }] });
  assert.equal(m.ok, true);
  await AN.importMetrics(T.A.actor, vid, "SOCIAL", "MANUAL", { records: [{ date: "2026-12-05", channel: "instagram", followers: "130", reach: "900", engagements: "45" }] });
  const soc = await AN.loadAnalytics(T.A.actor, vid, { kind: "SOCIAL" });
  assert.equal(soc.totals.followers, 130); assert.equal(soc.source.label, "Manual entry");
  assert.equal((await AN.loadAnalytics(T.A.actor, vid, { kind: "ADS" })).source, null); // no data → no badge
  // tenant isolation
  await assert.rejects(() => AN.loadAnalytics(T.B.actor, vid, { kind: "SALES" }), denied);
  await assert.rejects(() => AN.importMetrics(T.B.actor, vid, "SALES", "CSV", { csv: good }), denied);
  assert.equal((await AN.loadAnalytics(T.B.actor, T.B.venture.id, { kind: "SALES" })).totals.orders, undefined);
});

test("adapters never claim a connection and stay off without credentials or flag", () => {
  const none = AD.adapterStatuses({});
  assert.equal(none.length >= 6, true);
  for (const a of none) { assert.equal(a.connected, false); assert.equal(a.state, "no_credentials"); }
  const keyed = AD.adapterStatuses({ STRIPE_SECRET_KEY: "sk_test_x", SHOPIFY_STORE_DOMAIN: "x", SHOPIFY_ADMIN_TOKEN: "y", SHOPIFY_VENTURE_ID: "v", PARTNERS_SYNC_SHOPIFY: "1", COURIER_API_KEY: "k", PARTNERS_SYNC_COURIER: "1" });
  assert.equal(keyed.find((a: any) => a.id === "stripe").state, "off");
  assert.equal(keyed.find((a: any) => a.id === "shopify").state, "ready"); // built, but still never "connected"
  assert.equal(keyed.find((a: any) => a.id === "courier").state, "not_built");
  for (const a of keyed) assert.equal(a.connected, false);
});

const mkApp = (status: string, isTest = true) => P.founderApplication.create({ data: { reference: `HF-G${Math.random().toString(36).slice(2, 8).toUpperCase()}`, idempotencyKey: `g${Math.random().toString(36).slice(2)}0123456789`, fullName: "Guard Founder", email: `g-${Math.random().toString(36).slice(2)}@example.test`, country: "IE", track: "CATALOG", stage: "IDEA", message: "m".repeat(30), status, isTest } });
const invited = async (status = "PROPOSAL_SIGNED", isTest = true) => {
  const app = await mkApp(status, isTest);
  const venture = await V.createVenture(staff, app.id);
  const email = `inv-${Math.random().toString(36).slice(2)}@example.test`;
  const { token } = await V.createInvite(staff, venture.id, email);
  return { app, venture, email, token };
};

test("invite acceptance re-checks eligibility and expiry in the transaction; dead applications are never revived", async () => {
  for (const dead of ["CLOSED", "DECLINED"]) {
    const x = await invited();
    assert.ok(await V.inviteDetails(x.token));
    await P.founderApplication.update({ where: { id: x.app.id }, data: { status: dead } });
    assert.equal(await V.inviteDetails(x.token), null);
    await assert.rejects(() => V.acceptInvite(x.token, "Dead Founder", "a-long-password-1"), status(410));
    assert.equal(await P.user.findUnique({ where: { email: x.email } }), null);
    assert.equal((await P.founderApplication.findUnique({ where: { id: x.app.id } })).status, dead);
    await assert.rejects(() => V.createInvite(staff, x.venture.id, "again@example.test"), status(409));
    await assert.rejects(() => OB.waiveOnboarding(staff, x.venture.id, "Trying to revive a dead application"), status(409));
  }
  const expired = await invited();
  await P.accessLink.updateMany({ where: { ventureId: expired.venture.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await assert.rejects(() => V.acceptInvite(expired.token, "Late Founder", "a-long-password-1"), status(410));
  const revoked = await invited();
  await P.accessLink.updateMany({ where: { ventureId: revoked.venture.id }, data: { revokedAt: new Date() } });
  await assert.rejects(() => V.acceptInvite(revoked.token, "Revoked Founder", "a-long-password-1"), status(410));
  // two simultaneous accepts: exactly one account
  const race = await invited();
  const res = await Promise.allSettled([V.acceptInvite(race.token, "Racer One", "a-long-password-1"), V.acceptInvite(race.token, "Racer Two", "a-long-password-2")]);
  assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await P.user.count({ where: { email: race.email } }), 1);
});

test("an existing verified retail account is never converted or silently linked", async () => {
  const app = await mkApp("PROPOSAL_SIGNED");
  const venture = await V.createVenture(staff, app.id);
  await P.user.create({ data: { email: "shopper@example.test", role: "CUSTOMER", passwordHash: "x", emailVerified: new Date() } });
  await assert.rejects(() => V.createInvite(staff, venture.id, "Shopper@Example.test"), status(409));
  // a link that was minted before the retail account existed: acceptance refuses and does not burn the link
  const { token } = await V.createInvite(staff, venture.id, "later@example.test");
  await P.user.create({ data: { email: "later@example.test", role: "CUSTOMER", passwordHash: "x", emailVerified: new Date() } });
  await assert.rejects(() => V.acceptInvite(token, "Later Person", "a-long-password-1"), status(409));
  assert.equal((await P.accessLink.findFirst({ where: { ventureId: venture.id, email: "later@example.test" } })).usedAt, null);
  assert.equal((await P.user.findUnique({ where: { email: "later@example.test" } })).role, "CUSTOMER");
  assert.equal(await P.ventureMember.count({ where: { ventureId: venture.id } }), 0);
});

test("onboarding session is limited until a confirmed MANUAL payment or an audited waiver", async () => {
  const x = await invited("PROPOSAL_SIGNED", false); // a real (non-demo) venture
  await V.acceptInvite(x.token, "New Founder", "a-long-password-1");
  const user = await P.user.findUnique({ where: { email: x.email } });
  const f = { id: user.id, role: "FOUNDER" };
  const vid = x.venture.id;
  const SP = await import("@/lib/portal/portal");
  const Q = await import("@/lib/portal/queries");
  // limited: billing, messages, documents yes; operational no
  await SP.postMessage(f, vid, "Hello team, ready to start");
  assert.equal((await Q.loadMessages(f, vid)).length, 1);
  await Q.loadDocuments(f, vid);
  assert.deepEqual(await F.loadInvoices(f, vid), []);
  await assert.rejects(() => Q.loadApprovals(f, vid), denied);
  await assert.rejects(() => Q.loadOrders(f, vid), denied);
  await assert.rejects(() => F.loadSettlements(f, vid), denied);
  await assert.rejects(() => SO.loadCalendar(f, vid), denied);
  await assert.rejects(() => AN.loadAnalytics(f, vid, { kind: "SALES" }), denied);
  await assert.rejects(() => SP.requestSupplyOrder(f, vid, { kind: "SAMPLE", brief: "Samples before payment", lines: [{ sku: "A1", name: "x", quantity: 1 }] }), denied);

  // onboarding invoice: one only (no duplicate charge)
  const inv = await F.createInvoice(finance, vid, { kind: "ONBOARDING", lines: [{ description: "Launch fee", quantity: 1, unitCents: 99900 }] });
  await assert.rejects(() => F.createInvoice(finance, vid, { kind: "ONBOARDING", lines: [{ description: "Launch fee", quantity: 1, unitCents: 99900 }] }), status(409));
  await assert.rejects(() => P.invoice.create({ data: { ventureId: vid, number: "INV-DUPLICATE", kind: "ONBOARDING", currency: "USD", lines: [], totalCents: 1 } })); // DB index agrees
  await F.createInvoice(finance, vid, { kind: "REIMBURSEMENT", lines: [{ description: "Inventory", quantity: 1, unitCents: 5000 }] }); // other kinds unaffected
  await F.issueInvoice(finance, inv.id);
  assert.equal((await F.loadInvoices(f, vid)).length, 1); // founder sees issued, not drafts
  const manual = (amt: number, key: string, reference: string | null) => F.recordPayment(finance, inv.id, { amountCents: amt, currency: "USD", method: "MANUAL", reference, idempotencyKey: key });
  await assert.rejects(() => F.recordPayment(finance, inv.id, { amountCents: 99900, currency: "USD", method: "TEST", idempotencyKey: "onb-test-key-0001" }), status(422)); // test records are demo-only
  await assert.rejects(() => manual(99900, "onb-man-key-0001", null), status(400)); // manual needs a reconciled reference
  const part = await manual(50000, "onb-man-key-0002", "BANK-1001");
  assert.equal(part.activated, false);
  assert.equal((await P.venture.findUnique({ where: { id: vid } })).accessState, "ONBOARDING");
  const full = await manual(49900, "onb-man-key-0003", "BANK-1002");
  assert.equal(full.activated, true);
  assert.equal((await P.venture.findUnique({ where: { id: vid } })).activationVia, "PAYMENT");
  assert.equal((await P.founderApplication.findUnique({ where: { id: x.app.id } })).status, "PORTAL_ACTIVE");
  assert.deepEqual(await Q.loadOrders(f, vid), { orders: [], returns: [] }); // operational now
  assert.ok(await P.auditEvent.findFirst({ where: { ventureId: vid, action: "venture.activated_by_payment" } }));
});

test("a TEST payment never activates; the waiver is admin-only, reasoned, audited and once", async () => {
  const demo = await invited("PROPOSAL_SIGNED", true); // demo venture: TEST allowed
  await V.acceptInvite(demo.token, "Demo Founder", "a-long-password-1");
  const inv = await F.createInvoice(finance, demo.venture.id, { kind: "ONBOARDING", lines: [{ description: "Launch fee", quantity: 1, unitCents: 99900 }] });
  await F.issueInvoice(finance, inv.id);
  const r = await F.recordPayment(finance, inv.id, { amountCents: 99900, currency: "USD", method: "TEST", idempotencyKey: "demo-test-key-0001" });
  assert.equal(r.invoice.status, "PAID"); assert.equal(r.activated, false);
  assert.equal((await P.venture.findUnique({ where: { id: demo.venture.id } })).accessState, "ONBOARDING");
  await assert.rejects(() => OB.waiveOnboarding(finance, demo.venture.id, "Finance may not waive onboarding"), status(403));
  await assert.rejects(() => OB.waiveOnboarding(staff, demo.venture.id, "too short"), status(400));
  await OB.waiveOnboarding(staff, demo.venture.id, "Owner agreed in writing to start before payment");
  const v = await P.venture.findUnique({ where: { id: demo.venture.id } });
  assert.deepEqual([v.accessState, v.activationVia, v.activatedById], ["ACTIVE", "WAIVER", "staff1"]);
  assert.match(v.waiverReason, /Owner agreed/);
  assert.equal((await P.founderApplication.findUnique({ where: { id: demo.app.id } })).status, "PORTAL_ACTIVE");
  assert.ok(await P.auditEvent.findFirst({ where: { ventureId: demo.venture.id, action: "venture.activated_by_waiver" } }));
  await assert.rejects(() => OB.waiveOnboarding(staff, demo.venture.id, "Second waiver attempt here"), status(409));
});

test("failed document save leaves no orphaned private file", async () => {
  const { readdirSync, mkdtempSync: mk } = await import("node:fs");
  const SP = await import("@/lib/portal/portal");
  const priv = mk(path.join(tmpdir(), "hittica-private-"));
  process.env.PRIVATE_DIR = priv;
  const count = () => { try { return readdirSync(path.join(priv, "documents")).length; } catch { return 0; } };
  const before = count();
  await assert.rejects(() => SP.addDocument(T.A.actor, "no-such-venture", { title: "Doc title", kind: "OTHER", fileName: "a.pdf", data: Buffer.from("%PDF-1.4 x") }), denied);
  await assert.rejects(() => SP.addDocument(T.A.actor, T.A.venture.id, { title: "x", kind: "OTHER", fileName: "a.pdf", data: Buffer.from("%PDF-1.4 x") }), status(400)); // bad title: rejected before disk
  assert.equal(count(), before);
  // force the DB write to fail after the file exists
  await P.$executeRawUnsafe('CREATE TRIGGER "test_fail_doc" BEFORE INSERT ON "VentureDocument" BEGIN SELECT RAISE(ABORT, \'simulated DB failure\'); END');
  await assert.rejects(() => SP.addDocument(T.A.actor, T.A.venture.id, { title: "Valid title", kind: "OTHER", fileName: "a.pdf", data: Buffer.from("%PDF-1.4 x") }), () => true);
  await P.$executeRawUnsafe('DROP TRIGGER "test_fail_doc"');
  assert.equal(count(), before);
  await SP.addDocument(T.A.actor, T.A.venture.id, { title: "Valid title", kind: "OTHER", fileName: "a.pdf", data: Buffer.from("%PDF-1.4 x") });
  assert.equal(count(), before + 1);
  delete process.env.PRIVATE_DIR;
});

test("every integrity trigger survives the full migration chain", async () => {
  const names = (await P.$queryRawUnsafe("select name from sqlite_master where type='trigger'")).map((r: any) => r.name);
  for (const t of ["AuditEvent_no_update", "AuditEvent_no_delete", "StockMovement_no_update", "StockMovement_no_delete", "Payment_no_update", "Payment_no_delete", "Settlement_frozen_update", "Settlement_frozen_delete", "LedgerEntry_frozen", "LedgerEntry_core_immutable", "LedgerEntry_no_delete_confirmed"]) assert.ok(names.includes(t), `missing trigger ${t}`);
});
