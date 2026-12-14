/* Admin Founders workspace: suspension gate (every founder path), idempotent audited pause/resume, listing filters, audit pagination. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-founders-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, V: any, F: any, S: any, Q: any, FD: any, ONB: any, CORE: any;
const status = (e: unknown) => (e as { status?: number }).status;
let admin: { id: string; role: string }, finance: { id: string; role: string }, fA: { id: string; role: string }, fB: { id: string; role: string };
let vA: any, vB: any, paymentId: string, docId: string;

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma;
  V = await import("@/lib/portal/ventures");
  F = await import("@/lib/portal/finance");
  S = await import("@/lib/portal/portal");
  Q = await import("@/lib/portal/queries");
  FD = await import("@/lib/admin/founders");
  ONB = await import("@/lib/portal/onboarding");
  CORE = await import("@/lib/portal/core");
  const a = await P.user.create({ data: { email: "admin@example.test", name: "Ada Admin", role: "ADMIN", passwordHash: "x" } });
  admin = { id: a.id, role: "ADMIN" };
  const f = await P.user.create({ data: { email: "fin@example.test", name: "Fin Ance", role: "FINANCE", passwordHash: "x" } });
  finance = { id: f.id, role: "FINANCE" };
  const ua = await P.user.create({ data: { email: "a@founder.test", name: "Alma Founder", role: "FOUNDER", passwordHash: "x" } });
  const ub = await P.user.create({ data: { email: "b@founder.test", name: "Bruno Founder", role: "FOUNDER", passwordHash: "x" } });
  fA = { id: ua.id, role: "FOUNDER" }; fB = { id: ub.id, role: "FOUNDER" };
  vA = await P.venture.create({ data: { name: "Atelier Alma", isDemo: true, accessState: "ACTIVE", managerId: a.id } });
  vB = await P.venture.create({ data: { name: "Bruno Leather", isDemo: false, accessState: "ONBOARDING" } });
  await P.ventureMember.create({ data: { ventureId: vA.id, userId: ua.id, role: "OWNER" } });
  await P.ventureMember.create({ data: { ventureId: vB.id, userId: ub.id, role: "OWNER" } });
  // a TEST payment on A (receipt), a document row on A, a message
  const inv = await F.createInvoice(admin, vA.id, { lines: [{ description: "Fixture", quantity: 1, unitCents: 10_000 }], isDemo: true });
  await F.issueInvoice(admin, inv.id);
  const p = await F.recordPayment(admin, inv.id, { amountCents: 10_000, currency: "USD", method: "TEST", reference: "fixture", idempotencyKey: "fixture-pay-0000001" });
  paymentId = p.id ?? (await P.payment.findFirst({ where: { invoiceId: inv.id } })).id;
  docId = (await P.ventureDocument.create({ data: { ventureId: vA.id, uploadedById: admin.id, kind: "OTHER", title: "Doc", fileName: "d.pdf", mime: "application/pdf", size: 3, storageKey: "missing/none.pdf" } })).id;
  await S.postMessage(fA, vA.id, "Hello from the founder");
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows file lock */ } });

test("pause: only ADMIN, needs a real reason, unknown venture 404", async () => {
  await assert.rejects(() => V.suspendVenture(finance, vA.id, "A perfectly long reason."), (e) => status(e) === 403);
  await assert.rejects(() => V.suspendVenture(fA, vA.id, "A perfectly long reason."), (e) => status(e) === 403);
  await assert.rejects(() => V.suspendVenture(admin, vA.id, "short"), (e) => status(e) === 400);
  await assert.rejects(() => V.suspendVenture(admin, "nope", "A perfectly long reason."), (e) => status(e) === 404);
  assert.equal((await P.venture.findUnique({ where: { id: vA.id } })).suspendedAt, null);
});

test("pause locks EVERY founder path for that venture only; staff + finance keep access; state and data retained", async () => {
  // before: founder A works
  assert.ok(await CORE.hasAccess(fA, vA.id));
  assert.equal((await Q.loadMessages(fA, vA.id)).length, 1);
  assert.equal((await F.loadReceipt(fA, paymentId)).id, paymentId);
  assert.equal((await V.suspendVenture(admin, vA.id, "Paused while the contract is reviewed.")).changed, true);
  // after: operational + onboarding scopes, queries, receipts, documents, writes, invite flows are all 404/closed
  assert.equal(await CORE.hasAccess(fA, vA.id, undefined, "operational"), false);
  assert.equal(await CORE.hasAccess(fA, vA.id, undefined, "onboarding"), false);
  for (const fn of [() => Q.loadMessages(fA, vA.id), () => Q.loadApprovals(fA, vA.id), () => Q.loadDocuments(fA, vA.id), () => Q.loadStock(fA, vA.id),
    () => F.loadInvoices(fA, vA.id), () => F.loadReceipt(fA, paymentId), () => S.readDocument(fA, docId), () => S.postMessage(fA, vA.id, "still there?")]) {
    await assert.rejects(fn, (e) => status(e) === 404);
  }
  assert.equal(await V.inviteDetails("x".repeat(30)), null);
  // tenant boundary: founder B (another venture) is unaffected; staff and finance keep their access
  assert.ok(await CORE.hasAccess(fB, vB.id, undefined, "onboarding"));
  assert.equal((await Q.loadMessages(admin, vA.id)).length, 1);
  assert.equal((await F.loadReceipt(finance, paymentId)).id, paymentId);
  assert.ok((await F.loadInvoices(finance, vA.id)).length === 1);
  // onboarding state and every record are retained
  const v = await P.venture.findUnique({ where: { id: vA.id } });
  assert.equal(v.accessState, "ACTIVE"); assert.ok(v.suspendedAt); assert.match(v.suspendedReason, /contract/);
  assert.equal(await P.invoice.count({ where: { ventureId: vA.id } }), 1);
  assert.equal(await P.ventureMessage.count({ where: { ventureId: vA.id } }), 1);
});

test("pause is idempotent (no second audit event); a pending invite cannot be accepted while paused", async () => {
  assert.equal((await V.suspendVenture(admin, vA.id, "Second click should change nothing.")).changed, false);
  assert.equal(await P.auditEvent.count({ where: { ventureId: vA.id, action: "venture.suspended" } }), 1);
  assert.equal((await P.venture.findUnique({ where: { id: vA.id } })).suspendedReason, "Paused while the contract is reviewed."); // first reason kept
  const link = await V.createInvite(admin, vA.id, "new.person@example.test");
  assert.equal(await V.inviteDetails(link.token), null);
  await assert.rejects(() => V.acceptInvite(link.token, "New Person", "a-long-password-1"), (e) => status(e) === 410);
  assert.equal(await P.user.count({ where: { email: "new.person@example.test" } }), 0);
});

test("resume restores exactly what was there, is audited with its reason, and is idempotent", async () => {
  await assert.rejects(() => V.resumeVenture(fA, vA.id, "I would like back in please"), (e) => status(e) === 403);
  await assert.rejects(() => V.resumeVenture(admin, vA.id, "short"), (e) => status(e) === 400);
  assert.equal((await V.resumeVenture(admin, vA.id, "Contract signed; access restored.")).changed, true);
  assert.equal((await V.resumeVenture(admin, vA.id, "Second click should change nothing.")).changed, false);
  assert.equal(await P.auditEvent.count({ where: { ventureId: vA.id, action: "venture.resumed" } }), 1);
  assert.ok(await CORE.hasAccess(fA, vA.id, undefined, "operational"));
  assert.equal((await Q.loadMessages(fA, vA.id)).length, 1);
  const v = await P.venture.findUnique({ where: { id: vA.id } });
  assert.deepEqual([v.accessState, v.suspendedAt, v.suspendedReason, v.suspendedById], ["ACTIVE", null, null, null]);
  const ev = await P.auditEvent.findFirst({ where: { ventureId: vA.id, action: "venture.resumed" } });
  assert.equal(ev.meta.pausedFor, "Paused while the contract is reviewed.");
});

test("listing filters: state, manager, demo, search (brand / founder / application), needs-action, input sanitising, staff only", async () => {
  const app = await P.founderApplication.create({ data: { reference: "HF-LISTQ1", idempotencyKey: "list-founder-q1-0123456789", fullName: "Ignatius Reilly", email: "ign@example.test", country: "IE", track: "CATALOG", stage: "IDEA", message: "x", brandName: "Zebra Hide Works", status: "PAID" } });
  const vC = await P.venture.create({ data: { name: "Plain Name Co", applicationId: app.id, isDemo: false, accessState: "ONBOARDING" } });
  await FD.listFounders(admin, {}); // smoke
  const ids = async (q: any) => (await FD.listFounders(admin, q)).rows.map((r: any) => r.name).sort();
  assert.deepEqual(await ids({}), ["Atelier Alma", "Bruno Leather", "Plain Name Co"]);
  assert.deepEqual(await ids({ state: "active" }), ["Atelier Alma"]);
  assert.deepEqual(await ids({ state: "onboarding" }), ["Bruno Leather", "Plain Name Co"]);
  await V.suspendVenture(admin, vB.id, "Paused for the filter test.");
  assert.deepEqual(await ids({ state: "paused" }), ["Bruno Leather"]);
  assert.deepEqual(await ids({ state: "onboarding" }), ["Plain Name Co"]); // paused is its own state
  assert.deepEqual(await ids({ manager: admin.id }), ["Atelier Alma"]);
  assert.deepEqual(await ids({ manager: "none" }), ["Bruno Leather", "Plain Name Co"]);
  assert.deepEqual(await ids({ demo: "demo" }), ["Atelier Alma"]);
  assert.deepEqual(await ids({ demo: "real" }), ["Bruno Leather", "Plain Name Co"]);
  assert.deepEqual(await ids({ q: "alma" }), ["Atelier Alma"]); // venture name + founder name (case-insensitive)
  assert.deepEqual(await ids({ q: "b@founder.test" }), ["Bruno Leather"]); // member email
  assert.deepEqual(await ids({ q: "Zebra" }), ["Plain Name Co"]); // application brand, though the venture name differs
  assert.deepEqual(await ids({ q: "HF-LISTQ1" }), ["Plain Name Co"]); // application reference
  assert.deepEqual(await ids({ q: "no such founder" }), []);
  assert.deepEqual(await ids({ state: "active", demo: "real" }), []); // filters combine (AND)
  // needs action: only Hittica-side items count (a pending founder approval does not)
  await S.requestApproval(admin, vC.id, { kind: "BRANDING", title: "Logo", detail: "x" });
  assert.deepEqual(await ids({ attention: true }), ["Atelier Alma"]); // only because the founder wrote last (reply due); the pending approval is the founder's court
  await P.supplyOrder.create({ data: { ventureId: vC.id, reference: "SO-TEST1", kind: "SAMPLE", status: "REQUESTED", brief: "Two belts" } });
  assert.deepEqual(await ids({ attention: true }), ["Atelier Alma", "Plain Name Co"]);
  const sum = await FD.founderSummary(admin);
  assert.deepEqual([sum.total, sum.active, sum.paused, sum.onboarding, sum.needAction, sum.unassigned, sum.demo], [3, 1, 1, 1, 2, 2, 1]);
  // work figures are per venture and typed
  const w = FD.workOf(await FD.loadWork(), vC.id);
  assert.deepEqual([w.quotesToGive, w.approvalsPending, w.awaitingReply], [1, 1, false]);
  assert.equal(FD.actionsOf(w), 1);
  assert.equal(FD.workOf(await FD.loadWork(), vA.id).awaitingReply, true); // founder wrote last, no staff reply yet
  // sanitising: unknown values dropped, never thrown; staff only
  assert.deepEqual(FD.parseFounderQuery({ state: "hacked", demo: "x", page: "-4", q: ["a", "b"], attention: "0" }), { q: "a", state: undefined, manager: undefined, demo: undefined, attention: undefined, page: 1 });
  await assert.rejects(() => FD.listFounders(finance, {}), (e) => status(e) === 403);
  await assert.rejects(() => FD.founderSummary(fA), (e) => status(e) === 403);
});

test("listing pages (20 per page, stable order) and the audit trail pages newest first with actor names", async () => {
  for (let i = 0; i < FD.PAGE_SIZE + 3; i++) await P.venture.create({ data: { name: `Bulk ${String(i).padStart(2, "0")}`, isDemo: true } });
  const p1 = await FD.listFounders(admin, { demo: "demo" }), p2 = await FD.listFounders(admin, { demo: "demo", page: 2 });
  assert.equal(p1.count, FD.PAGE_SIZE + 3 + 1); assert.equal(p1.pages, 2); assert.equal(p1.rows.length, FD.PAGE_SIZE); assert.equal(p2.rows.length, 4);
  assert.equal(new Set([...p1.rows, ...p2.rows].map((r: any) => r.id)).size, FD.PAGE_SIZE + 4); // no overlap, none missing
  for (let i = 0; i < 25; i++) await P.auditEvent.create({ data: { actorType: "STAFF", actorId: admin.id, ventureId: vA.id, action: `test.event_${i}`, entityType: "Venture", entityId: vA.id, at: new Date(Date.now() + i * 1000) } });
  const a1 = await FD.ventureAudit(admin, vA.id, 1), a2 = await FD.ventureAudit(admin, vA.id, 2);
  assert.equal(a1.events.length, 20); assert.ok(a2.events.length > 0); assert.equal(a1.pages, Math.ceil(a1.count / 20));
  assert.equal(a1.events[0].action, "test.event_24"); // newest first
  assert.equal(a1.events[0].actor, "Ada Admin");
  const all = [...a1.events, ...a2.events]; assert.deepEqual(all.map((e: any) => +new Date(e.at)), all.map((e: any) => +new Date(e.at)).sort((x: number, y: number) => y - x));
  assert.ok(all.some((e: any) => e.action === "venture.resumed" && /restored/.test(e.reason ?? ""))); // reasons surface
  await assert.rejects(() => FD.ventureAudit(finance, vA.id), (e) => status(e) === 403);
  assert.equal((await FD.ventureAudit(admin, vA.id, -3 as never)).page, 1);
  void ONB;
});

test("directory: out-of-range page lands on the last page; application-only matches are never truncated; staff cannot use founder-only actions", async () => {
  const far = await FD.listFounders(admin, { demo: "demo", page: 999 });
  assert.equal(far.page, far.pages); assert.ok(far.rows.length > 0);
  assert.equal((await FD.listFounders(admin, { q: "no such founder", page: 7 })).page, 1);
  // 205 ventures whose only link to the search term is their application (more than any internal cap)
  for (let i = 0; i < 205; i++) {
    const a = await P.founderApplication.create({ data: { reference: `HF-CAP${i}`, idempotencyKey: `cap-founder-key-${String(i).padStart(6, "0")}`, fullName: "Cap Person", email: `cap${i}@example.test`, country: "IE", track: "CATALOG", stage: "IDEA", message: "x", brandName: "Capstone Hide", status: "PAID" } });
    await P.venture.create({ data: { name: `Venture ${i}`, applicationId: a.id, isDemo: true } });
  }
  const hit = await FD.listFounders(admin, { q: "Capstone" });
  assert.equal(hit.count, 205);
  // founder-only action: even ADMIN/FINANCE staff are refused (404), and a paused founder is refused too
  const ap = await S.requestApproval(admin, vA.id, { kind: "BRANDING", title: "Gate test", detail: "x" });
  const apId = ap.id ?? (await P.approval.findFirst({ where: { ventureId: vA.id, title: "Gate test" } })).id;
  for (const who of [admin, finance]) await assert.rejects(() => S.decideApproval(who, apId, "APPROVED", null), (e) => status(e) === 404);
  await V.suspendVenture(admin, vA.id, "Paused to prove the founder action is closed.");
  await assert.rejects(() => S.decideApproval(fA, apId, "APPROVED", null), (e) => status(e) === 404);
  await V.resumeVenture(admin, vA.id, "Restored after the founder action check.");
  await S.decideApproval(fA, apId, "APPROVED", null);
});
