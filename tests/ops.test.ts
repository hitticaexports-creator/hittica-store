/* Founder operations: named manager, email intents (dry-run, no token leakage), FINANCE scope, legacy redirects. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-ops-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, V: any, F: any, N: any, ONB: any;
const admin = { id: "admin1", role: "ADMIN" };
let finance: { id: string; role: string }, founder: { id: string; role: string }, venture: any, other: any;
const status = (e: unknown) => (e as { status?: number }).status;

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma;
  V = await import("@/lib/portal/ventures");
  F = await import("@/lib/portal/finance");
  N = await import("@/lib/partners/notify");
  ONB = await import("@/lib/portal/onboarding");
  const mgr = await P.user.create({ data: { email: "mgr@example.test", name: "Mira Hale", role: "ADMIN", passwordHash: "x" } });
  admin.id = mgr.id;
  const fin = await P.user.create({ data: { email: "fin@example.test", name: "Fin Ance", role: "FINANCE", passwordHash: "x" } });
  finance = { id: fin.id, role: "FINANCE" };
  const f = await P.user.create({ data: { email: "f@example.test", role: "FOUNDER", passwordHash: "x" } });
  founder = { id: f.id, role: "FOUNDER" };
  venture = await P.venture.create({ data: { name: "Ops Venture", isDemo: true } });
  other = await P.venture.create({ data: { name: "Other Venture", isDemo: true } });
  await P.ventureMember.create({ data: { ventureId: venture.id, userId: f.id } });
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows file lock */ } });

test("manager: admin assigns a staff user; founder sees the name only; clearing works; others refused", async () => {
  assert.equal(await V.loadManager(founder, venture.id), null);
  await assert.rejects(() => V.assignManager(finance, venture.id, admin.id), (e) => status(e) === 403); // finance cannot assign
  await assert.rejects(() => V.assignManager(admin, venture.id, founder.id), (e) => status(e) === 422); // a founder cannot be the manager
  await V.assignManager(admin, venture.id, finance.id);
  assert.deepEqual(await V.loadManager(founder, venture.id), { name: "Fin Ance" });
  await assert.rejects(() => V.loadManager(founder, other.id), (e) => status(e) === 404); // not their venture
  await V.assignManager(admin, venture.id, null);
  assert.equal(await V.loadManager(founder, venture.id), null);
  assert.ok(await P.auditEvent.findFirst({ where: { ventureId: venture.id, action: "manager.assigned" } }));
});

test("email intents: dry-run only, link in the body but never in logs or audit", async () => {
  delete process.env.PARTNERS_NOTIFY_LIVE;
  const logs: string[] = [];
  const keep = { i: console.info, e: console.error, w: console.warn, l: console.log };
  console.info = console.error = console.warn = console.log = (...a: unknown[]) => { logs.push(a.map(String).join(" ")); };
  try {
    const { token, path: p } = await V.createInvite(admin, venture.id, "newfounder@example.test");
    assert.equal(await N.notifyInvite({ to: "newfounder@example.test", ventureName: "Ops Venture", path: p, isTest: false }), "dry-run");
    const st = await V.createStatusLink(admin, (await P.founderApplication.create({ data: { reference: "HF-OPS001", idempotencyKey: "ops-key-0123456789012", fullName: "Ops App", email: "app@example.test", country: "IE", track: "CATALOG", stage: "IDEA", categories: ["Belts"], message: "m".repeat(30), consentVersion: "x", consentAt: new Date(), isTest: true } })).id);
    assert.equal(await N.notifyStatusLink({ to: "app@example.test", reference: "HF-OPS001", path: st.path, isTest: true }), "dry-run");
    const sink = N.dryRunSink();
    assert.ok(sink.some((n: any) => n.kind === "portal-invite" && n.text.includes(token) && /^https:\/\//.test(n.text.match(/https?:\/\/\S+/)![0])));
    assert.ok(sink.some((n: any) => n.kind === "status-link" && n.text.includes(st.token)));
    const out = logs.join("\n");
    assert.ok(out.includes("portal-invite") && out.includes("n***@example.test"));
    assert.equal(out.includes(token) || out.includes(st.token), false, "token leaked into logs");
    assert.equal(JSON.stringify(await P.auditEvent.findMany()).includes(token), false, "token leaked into audit");
  } finally { Object.assign(console, { info: keep.i, error: keep.e, warn: keep.w, log: keep.l }); }
});

test("FINANCE role: can run invoices, payments and the ledger; cannot assign managers, waive, agree terms or invite", async () => {
  const inv = await F.createInvoice(finance, venture.id, { kind: "REIMBURSEMENT", lines: [{ description: "Stock", quantity: 1, unitCents: 10_000 }], isDemo: true });
  await F.issueInvoice(finance, inv.id);
  const r = await F.recordPayment(finance, inv.id, { amountCents: 10_000, currency: "USD", method: "MANUAL", reference: "BANK-REF-1", idempotencyKey: "fin-pay-0000000001" });
  assert.equal(r.invoice.status, "PAID");
  assert.ok((await F.loadLedger(finance, venture.id)).length >= 0);
  assert.ok((await F.loadInvoices(finance, other.id)).length === 0); // finance sees every venture's books, by design
  await assert.rejects(() => ONB.waiveOnboarding(finance, venture.id, "Finance should not be able to waive"), (e) => status(e) === 403);
  await assert.rejects(() => F.confirmSettlementTerms(finance, venture.id, { reserveBps: 1000, note: "Finance must not set terms" }), (e) => [403, 422].includes(status(e) as number));
  await assert.rejects(() => V.createInvite(finance, venture.id, "x@example.test"), (e) => status(e) === 403);
  // a founder / customer is not finance
  await assert.rejects(() => F.createInvoice(founder, venture.id, { lines: [{ description: "x", quantity: 1, unitCents: 1 }] }), (e) => status(e) === 403);
});

test("legacy redirects: off by default; on maps retail paths to .com and /b2b to /trade; partner routes win collisions", async () => {
  const S = await import("@/lib/partners/site");
  delete process.env.PARTNERS_LEGACY_REDIRECTS;
  assert.equal(S.legacyTarget("/shop"), null);
  process.env.PARTNERS_LEGACY_REDIRECTS = "1"; process.env.RETAIL_SITE_URL = "https://hittica.com";
  assert.deepEqual(S.legacyTarget("/shop/belts", "?sort=price"), { url: "https://hittica.com/shop/belts?sort=price", sameHost: false, status: 301 });
  assert.deepEqual(S.legacyTarget("/product/atelier-bifold"), { url: "https://hittica.com/product/atelier-bifold", sameHost: false, status: 301 });
  // private/session paths: temporary 307, entry page only, no query, no order number
  assert.deepEqual(S.legacyTarget("/account/orders", "?token=secret"), { url: "https://hittica.com/account", sameHost: false, status: 307 });
  assert.deepEqual(S.legacyTarget("/checkout", "?x=1"), { url: "https://hittica.com/checkout", sameHost: false, status: 307 });
  const conf = S.legacyTarget("/order-confirmation/HT-123456", "?payment_intent=pi_secret");
  assert.deepEqual(conf, { url: "https://hittica.com/account", sameHost: false, status: 307 });
  assert.equal(JSON.stringify(conf).includes("HT-123456") || JSON.stringify(conf).includes("pi_secret"), false);
  assert.deepEqual(S.legacyTarget("/b2b"), { url: "/trade", sameHost: true, status: 301 });
  assert.deepEqual(S.legacyTarget("/b2b/category/x"), { url: "/trade", sameHost: true, status: 301 });
  for (const p of ["/about", "/trade", "/founders", "/portal/login", "/api/portal/x", "/admin", "/cart", "/unknown", "/shop/Bad%20Slug/extra"]) assert.equal(S.legacyTarget(p), null, p);
  delete process.env.PARTNERS_LEGACY_REDIRECTS;
});
