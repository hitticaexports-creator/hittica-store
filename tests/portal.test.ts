/* Hittica Partners portal: tenant isolation, flows and invariants against a throwaway SQLite DB. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-portal-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, core: any, V: any, S: any, O: any;
const ids: Record<string, any> = {};
const staff = { id: "staff1", role: "ADMIN" };
const denied = (e: unknown) => (e as { status?: number }).status === 404 || (e as { status?: number }).status === 403;

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma;
  core = await import("@/lib/portal/core");
  V = await import("@/lib/portal/ventures");
  S = await import("@/lib/portal/portal");
  O = await import("@/lib/portal/orders");
  for (const k of ["A", "B"]) {
    const user = await P.user.create({ data: { email: `${k.toLowerCase()}@example.test`, role: "FOUNDER", passwordHash: "x" } });
    const venture = await P.venture.create({ data: { name: `Venture ${k}`, isDemo: true, accessState: "ACTIVE" } });
    await P.ventureMember.create({ data: { ventureId: venture.id, userId: user.id } });
    ids[k] = { actor: { id: user.id, role: "FOUNDER" }, venture };
    await O.adjustStock(staff, venture.id, { sku: "BELT-1", name: "Belt", delta: 10 });
  }
  ids.guest = { id: "nobody", role: "CUSTOMER" };
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may hold the file briefly */ } });

const mkOrder = async (k: string, qty = 4) =>
  O.createCustomerOrder(ids[k].actor, ids[k].venture.id, { customer: "Demo Customer", lines: [{ sku: "BELT-1", quantity: qty, unitCents: 5000 }], isDemo: true });
const item = (k: string) => P.stockItem.findUnique({ where: { ventureId_sku: { ventureId: ids[k].venture.id, sku: "BELT-1" } } });

test("tenant isolation: other founder and guest are denied, including by indirect ids", async () => {
  const oA = await mkOrder("A");
  const oB = await mkOrder("B");
  const lineB = (await P.customerOrderLine.findFirst({ where: { orderId: oB.id } })).id;
  const approval = await S.requestApproval(staff, ids.A.venture.id, { kind: "BRANDING", title: "Logo v1" });
  const doc = await S.addDocument(ids.A.actor, ids.A.venture.id, { title: "Artwork", kind: "ARTWORK", fileName: "a.pdf", data: Buffer.from("%PDF-1.4 demo") });
  const supply = await S.requestSupplyOrder(ids.A.actor, ids.A.venture.id, { kind: "SAMPLE", brief: "Two belt samples please", lines: [{ sku: "BELT-1", name: "Belt", quantity: 2 }] });

  for (const who of [ids.B.actor, ids.guest]) {
    await assert.rejects(() => S.readDocument(who, doc.id), denied);
    await assert.rejects(() => O.approveOrder(who, oA.id), denied);
    await assert.rejects(() => O.createReturn(who, oA.id, { lines: [] }), denied);
    await assert.rejects(() => S.decideApproval(who, approval.id, "APPROVED", null), denied);
    await assert.rejects(() => S.decideSupplyQuote(who, supply.id, true), denied);
    await assert.rejects(() => S.requestSupplyOrder(who, ids.A.venture.id, { kind: "SAMPLE", brief: "Sneaky brief here", lines: [{ sku: "X1", name: "x", quantity: 1 }] }), denied);
    await assert.rejects(() => S.postMessage(who, ids.A.venture.id, "hello"), denied);
    await assert.rejects(() => S.overview(who, ids.A.venture.id), denied);
  }
  // Staff may not decide a founder's approval for them.
  await assert.rejects(() => S.decideApproval(staff, approval.id, "APPROVED", null), denied);
  // Indirect ids: a line from tenant B's order cannot be used on tenant A's order or approval.
  await O.approveOrder(ids.A.actor, oA.id);
  await assert.rejects(() => O.createShipment(staff, oA.id, { carrier: "UPS", tracking: "1Z999", lines: [{ orderLineId: lineB, quantity: 1 }] }), (e: any) => e.status === 422);
  const otherDoc = await S.addDocument(ids.B.actor, ids.B.venture.id, { title: "B file", kind: "OTHER", fileName: "b.pdf", data: Buffer.from("%PDF-1.4 b") });
  await assert.rejects(() => S.requestApproval(staff, ids.A.venture.id, { kind: "STORE", title: "Store", documentId: otherDoc.id }), (e: any) => e.status === 422);
  // Founder cannot use staff-only actions.
  await assert.rejects(() => O.createShipment(ids.A.actor, oA.id, { carrier: "UPS", tracking: "1Z999", lines: [] }), denied);
  await assert.rejects(() => O.adjustStock(ids.A.actor, ids.A.venture.id, { sku: "BELT-1", delta: 5 }), denied);
  // Same-tenant founder works.
  assert.equal((await S.readDocument(ids.A.actor, doc.id)).doc.id, doc.id);
});

test("order → partial shipments → return → restock exactly once; stock ledger balances", async () => {
  const before0 = await item("A");
  const o = await mkOrder("A", 4);
  await O.approveOrder(ids.A.actor, o.id);
  let i = await item("A");
  assert.equal(i.reserved, before0.reserved + 4);
  await assert.rejects(() => O.approveOrder(ids.A.actor, o.id), (e: any) => e.status === 409);
  const line = (await P.customerOrderLine.findFirst({ where: { orderId: o.id } })).id;
  await O.createShipment(staff, o.id, { carrier: "UPS", tracking: "TRK-1", lines: [{ orderLineId: line, quantity: 1 }] });
  assert.equal((await P.customerOrder.findUnique({ where: { id: o.id } })).status, "PARTIALLY_SHIPPED");
  await assert.rejects(() => O.createShipment(staff, o.id, { carrier: "UPS", tracking: "TRK-X", lines: [{ orderLineId: line, quantity: 4 }] }), (e: any) => e.status === 422);
  await O.createShipment(staff, o.id, { carrier: "DHL", tracking: "TRK-2", lines: [{ orderLineId: line, quantity: 3 }] });
  assert.equal((await P.customerOrder.findUnique({ where: { id: o.id } })).status, "SHIPPED");
  assert.equal(await P.shipment.count({ where: { orderId: o.id } }), 2);
  i = await item("A");
  assert.equal(i.onHand, before0.onHand - 4); assert.equal(i.reserved, before0.reserved);

  await assert.rejects(() => O.createReturn(ids.A.actor, o.id, { lines: [{ orderLineId: line, quantity: 5 }] }), (e: any) => e.status === 422);
  const r = await O.createReturn(ids.A.actor, o.id, { reason: "Wrong size", lines: [{ orderLineId: line, quantity: 2 }] });
  await assert.rejects(() => O.restockReturn(staff, r.id), (e: any) => e.status === 409); // not received yet
  await O.receiveReturn(staff, r.id, 5000);
  const results = await Promise.allSettled([O.restockReturn(staff, r.id), O.restockReturn(staff, r.id), O.restockReturn(staff, r.id)]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await item("A")).onHand, before0.onHand - 4 + 2);
  assert.equal(await P.stockMovement.count({ where: { type: "RETURN_RESTOCK", refId: r.id } }), 1);
  // ledger: sum of movements touching onHand equals onHand
  const mv = await P.stockMovement.findMany({ where: { stockItemId: i.id } });
  const onHandDelta = mv.filter((m: any) => ["ADJUST", "RECEIPT", "SHIP", "RETURN_RESTOCK"].includes(m.type)).reduce((s: number, m: any) => s + m.quantity, 0);
  assert.equal(onHandDelta, (await item("A")).onHand);
});

test("supply order: staff quotes, only the founder approves, production adds inbound, receipt lands once", async () => {
  const s = await S.requestSupplyOrder(ids.B.actor, ids.B.venture.id, { kind: "REORDER", brief: "Reorder of the belt in cognac", lines: [{ sku: "BELT-1", name: "Belt", quantity: 5 }] });
  await assert.rejects(() => S.startProduction(staff, s.id), (e: any) => e.status === 409);
  await S.quoteSupplyOrder(staff, s.id, 25000, "Includes packaging");
  await assert.rejects(() => S.decideSupplyQuote(staff, s.id, true), denied);
  await S.decideSupplyQuote(ids.B.actor, s.id, true);
  const b0 = await item("B");
  await S.startProduction(staff, s.id);
  assert.equal((await item("B")).inbound, b0.inbound + 5);
  await S.markReady(staff, s.id);
  await S.receiveSupply(staff, s.id);
  await assert.rejects(() => S.receiveSupply(staff, s.id), (e: any) => e.status === 409);
  const b1 = await item("B");
  assert.equal(b1.onHand, b0.onHand + 5); assert.equal(b1.inbound, b0.inbound);
  const history = await P.auditEvent.findMany({ where: { entityType: "SupplyOrder", entityId: s.id }, orderBy: { at: "asc" } });
  assert.deepEqual(history.map((h: any) => h.action), ["supply.requested", "supply.quoted", "supply.approved", "supply.in_production", "supply.ready", "supply.received"]);
});

test("onboarding: qualified only, single-use invite, status link scoped + revocable, audit immutable", async () => {
  const mkApp = (status: string) => P.founderApplication.create({ data: { reference: `HF-T${status.slice(0, 4)}${Math.random().toString(36).slice(2, 6)}`, idempotencyKey: `k${Math.random().toString(36).slice(2)}0123456789`, fullName: "Test Founder", email: `f-${Math.random().toString(36).slice(2)}@example.test`, country: "IE", track: "CATALOG", stage: "IDEA", message: "m".repeat(30), status, isTest: true } });
  const early = await mkApp("DISCOVERY");
  await assert.rejects(() => V.createVenture(staff, early.id), (e: any) => e.status === 422);
  const app = await mkApp("PROPOSAL_SIGNED");
  const venture = await V.createVenture(staff, app.id);
  await assert.rejects(() => V.createVenture(staff, app.id), (e: any) => e.status === 409);
  await assert.rejects(() => V.createVenture({ id: "x", role: "FOUNDER" }, app.id), denied);
  const { token } = await V.createInvite(staff, venture.id, "new.founder@example.test");
  assert.equal((await P.accessLink.findFirst({ where: { ventureId: venture.id, kind: "INVITE" } })).tokenHash.includes(token), false);
  await assert.rejects(() => V.acceptInvite(token, "New Founder", "short"), (e: any) => e.status === 400);
  await V.acceptInvite(token, "New Founder", "a-long-password-1");
  await assert.rejects(() => V.acceptInvite(token, "Again", "a-long-password-1"), (e: any) => e.status === 410);
  // Accepting only opens the limited onboarding session: no PORTAL_ACTIVE, no operational access.
  assert.equal((await P.founderApplication.findUnique({ where: { id: app.id } })).status, "PROPOSAL_SIGNED");
  assert.equal((await P.venture.findUnique({ where: { id: venture.id } })).accessState, "ONBOARDING");
  const user = await P.user.findUnique({ where: { email: "new.founder@example.test" } });
  assert.equal(user.role, "FOUNDER");
  assert.equal(await core.hasAccess({ id: user.id, role: "FOUNDER" }, venture.id), false);
  assert.equal(await core.hasAccess({ id: user.id, role: "FOUNDER" }, venture.id, P, "onboarding"), true);
  assert.equal(await core.hasAccess({ id: user.id, role: "FOUNDER" }, ids.A.venture.id), false);

  const sl = await V.createStatusLink(staff, app.id);
  const st = await V.statusByToken(sl.token);
  assert.deepEqual(Object.keys(st).sort(), ["applied", "label", "reference", "status", "updated"]);
  assert.equal(await V.statusByToken("x".repeat(32)), null);
  await V.revokeLink(staff, (await P.accessLink.findFirst({ where: { kind: "STATUS", applicationId: app.id } })).id);
  assert.equal(await V.statusByToken(sl.token), null);

  const ev = await P.auditEvent.findFirst();
  await assert.rejects(() => P.auditEvent.update({ where: { id: ev.id }, data: { action: "tampered" } }));
  await assert.rejects(() => P.auditEvent.delete({ where: { id: ev.id } }));
});
