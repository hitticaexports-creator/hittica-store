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
let P: any, F: any, SO: any, AN: any, O: any, AD: any;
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
  for (const k of ["A", "B"]) {
    const user = await P.user.create({ data: { email: `${k.toLowerCase()}@fin.test`, role: "FOUNDER", passwordHash: "x" } });
    const venture = await P.venture.create({ data: { name: `Venture ${k}`, isDemo: true } });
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

test("settlement: 50:50 after refunds, costs and reserve; odd cent to Hittica; frozen once signed off; no overlap with other tenants", async () => {
  // pure cents rule
  const s = F.splitSettlement(100001, 1000, 20000, 1000); // pool 79001, reserve floor(7900.1)=7900, distributable 71101
  assert.deepEqual([s.pool, s.reserveCents, s.distributableCents, s.founderCents, s.hitticaCents], [79001, 7900, 71101, 35550, 35551]);
  assert.match(s.roundingNote, /Odd cent/);
  for (let g = 0; g < 300; g++) { const x = F.splitSettlement(g * 37, g, g * 3, 1000); assert.equal(x.founderCents + x.hitticaCents, x.distributableCents); }
  const loss = F.splitSettlement(1000, 0, 5000, 1000);
  assert.deepEqual([loss.distributableCents, loss.founderCents, loss.hitticaCents, loss.reserveCents], [0, 0, 0, 0]);

  // DB-backed: approved + shipped + part-returned order in the current month
  const vid = T.A.venture.id;
  const o = await O.createCustomerOrder(T.A.actor, vid, { customer: "Demo", lines: [{ sku: "BELT-1", quantity: 4, unitCents: 25000 }], isDemo: true }); // 100000
  const placed = await O.createCustomerOrder(T.A.actor, vid, { customer: "Not approved", lines: [{ sku: "BELT-1", quantity: 1, unitCents: 99999 }], isDemo: true });
  await O.approveOrder(T.A.actor, o.id);
  const line = (await P.customerOrderLine.findFirst({ where: { orderId: o.id } })).id;
  await O.createShipment(staff, o.id, { carrier: "UPS", tracking: "TRK-FIN", lines: [{ orderLineId: line, quantity: 2 }] });
  const ret = await O.createReturn(T.A.actor, o.id, { lines: [{ orderLineId: line, quantity: 1 }] });
  await O.receiveReturn(staff, ret.id, 25000);
  const period = new Date().toISOString().slice(0, 7);
  const st = await F.prepareSettlement(finance, vid, { period, costs: [{ label: "Production", cents: 30000 }, { label: "Packaging", cents: 1 }] });
  // gross excludes the unapproved order; refund counted once; pool = 100000-25000-30001 = 44999; reserve 4499; distributable 40500
  assert.deepEqual([st.grossCents, st.refundsCents, st.costsCents, st.reserveCents, st.distributableCents, st.founderCents, st.hitticaCents], [100000, 25000, 30001, 4499, 40500, 20250, 20250]);
  void placed;
  const again = await F.prepareSettlement(finance, vid, { period, costs: [{ label: "Production", cents: 30001 }] }); // recalculation while draft updates in place
  assert.equal(again.id, st.id); assert.equal(await P.settlement.count({ where: { ventureId: vid, period } }), 1);
  assert.equal((await F.loadSettlements(T.A.actor, vid)).length, 0); // founders don't see drafts
  await F.signOffSettlement(finance, st.id);
  assert.equal((await F.loadSettlements(T.A.actor, vid)).length, 1);
  await assert.rejects(() => F.signOffSettlement(finance, st.id), status(409));
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period, costs: [] }), status(409));
  await assert.rejects(() => P.settlement.update({ where: { id: st.id }, data: { founderCents: 1 } }));
  await assert.rejects(() => F.loadSettlements(T.B.actor, vid), denied);
  const other = await F.prepareSettlement(finance, T.B.venture.id, { period, costs: [] });
  assert.equal(other.grossCents, 0);
  await assert.rejects(() => F.prepareSettlement(finance, vid, { period: "2026-13", costs: [] }), status(400));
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
  const keyed = AD.adapterStatuses({ STRIPE_SECRET_KEY: "sk_test_x", SHOPIFY_STORE_DOMAIN: "x", SHOPIFY_ADMIN_TOKEN: "y", PARTNERS_SYNC_SHOPIFY: "1" });
  assert.equal(keyed.find((a: any) => a.id === "stripe").state, "off");
  assert.equal(keyed.find((a: any) => a.id === "shopify").state, "not_built");
  for (const a of keyed) assert.equal(a.connected, false);
});
