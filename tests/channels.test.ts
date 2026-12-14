/* Shopify read-only sales ingest against a MOCKED provider contract, plus the CSV fallback. No network, no credentials. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "hittica-chan-"));
process.env.DATABASE_URL = `file:${path.join(dir, "t.db").replace(/\\/g, "/")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, SH: any, CS: any, AN: any, AD: any;
const admin = { id: "a", role: "ADMIN" };
let venture: any, founder: any;
const NOW = new Date("2026-12-15T10:00:00Z");
const node = (createdAt: string, status: string, amount: string, over: any = {}) => ({ node: { id: `gid://shopify/Order/${Math.random()}`, createdAt, cancelledAt: null, displayFinancialStatus: status, currentTotalPriceSet: { shopMoney: { amount, currencyCode: "USD" } }, ...over } });
const page = (edges: any[], next: string | null) => ({ ok: true, status: 200, json: async () => ({ data: { orders: { edges, pageInfo: { hasNextPage: !!next, endCursor: next } } } }) });
const env = { SHOPIFY_STORE_DOMAIN: "demo-store.myshopify.com", SHOPIFY_ADMIN_TOKEN: "shpat_mock_token_value", PARTNERS_SYNC_SHOPIFY: "1", SHOPIFY_VENTURE_ID: "" };

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  P = (await import("@/lib/prisma")).prisma; SH = await import("@/lib/integrations/shopify"); CS = await import("@/lib/portal/channel-sync"); AN = await import("@/lib/portal/analytics"); AD = await import("@/lib/integrations/adapters");
  const u = await P.user.create({ data: { email: "f@example.test", role: "FOUNDER", passwordHash: "x" } });
  venture = await P.venture.create({ data: { name: "Chan", isDemo: true, accessState: "ACTIVE" } });
  await P.ventureMember.create({ data: { ventureId: venture.id, userId: u.id } });
  founder = { id: u.id, role: "FOUNDER" }; env.SHOPIFY_VENTURE_ID = venture.id;
});
after(async () => { await P?.$disconnect?.(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* file lock */ } });

test("contract: URL, token header, pagination, only paid/part-refunded non-cancelled orders, per-day totals incl. zeros", async () => {
  const calls: any[] = [];
  const fetchImpl = async (url: string, init: any) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return calls.length === 1
      ? page([node("2026-12-10T09:00:00Z", "PAID", "100.50"), node("2026-12-10T11:00:00Z", "PARTIALLY_REFUNDED", "20.05"), node("2026-12-10T12:00:00Z", "PENDING", "999"), node("2026-12-11T12:00:00Z", "PAID", "50", { cancelledAt: "2026-12-11T13:00:00Z" })], "CUR1")
      : page([node("2026-12-11T08:00:00Z", "PAID", "10"), node("2026-12-11T09:00:00Z", "REFUNDED", "70"), node("2026-12-11T09:30:00Z", "VOIDED", "70")], null);
  };
  const days = await SH.fetchDailySales({ domain: "demo-store.myshopify.com", token: "tok_x", currency: "USD", from: "2026-12-09", to: "2026-12-12", fetchImpl });
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /^https:\/\/demo-store\.myshopify\.com\/admin\/api\/\d{4}-\d{2}\/graphql\.json$/);
  assert.equal(calls[0].init.headers["X-Shopify-Access-Token"], "tok_x");
  assert.equal(calls[0].body.variables.first, 250); assert.equal(calls[0].body.variables.after, null); assert.equal(calls[1].body.variables.after, "CUR1");
  assert.match(calls[0].body.variables.q, /created_at:>=2026-12-09T00:00:00Z/);
  assert.deepEqual(days, [
    { date: "2026-12-09", orders: 0, revenueCents: 0 }, { date: "2026-12-10", orders: 2, revenueCents: 12_055 },
    { date: "2026-12-11", orders: 1, revenueCents: 1_000 }, { date: "2026-12-12", orders: 0, revenueCents: 0 },
  ]);
});

test("errors: bad domain (SSRF guard), 401, 429, GraphQL throttle, currency mismatch, too many pages; token never in the message", async () => {
  const run = (over: any, fetchImpl?: any) => SH.fetchDailySales({ domain: "demo-store.myshopify.com", token: "SECRET_TOKEN_123", currency: "USD", from: "2026-12-10", to: "2026-12-10", fetchImpl, ...over });
  for (const d of ["evil.example.com", "169.254.169.254", "demo-store.myshopify.com.evil.io", "x.myshopify.com/../", "http://demo.myshopify.com"]) await assert.rejects(() => run({ domain: d }), /myshopify\.com/);
  await assert.rejects(() => run({}, async () => ({ ok: false, status: 401, json: async () => ({}) })), /refused the access token/);
  await assert.rejects(() => run({}, async () => ({ ok: false, status: 429, json: async () => ({}) })), /rate-limiting/);
  await assert.rejects(() => run({}, async () => ({ ok: true, status: 200, json: async () => ({ errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }] }) })), /throttled/);
  await assert.rejects(() => run({}, async () => page([node("2026-12-10T09:00:00Z", "PAID", "10", { currentTotalPriceSet: { shopMoney: { amount: "10", currencyCode: "EUR" } } })], null)), /sells in EUR/);
  await assert.rejects(() => run({ maxPages: 2 }, async () => page([], "more")), /more orders/);
  for (const f of [async () => ({ ok: false, status: 500, json: async () => ({}) })]) await assert.rejects(() => run({}, f), (e: Error) => !e.message.includes("SECRET_TOKEN_123"));
});

test("sync: staff + pilot venture + flag only; writes SALES batch (zeros supersede); founder/other ventures refused; unpaid never counted", async () => {
  const fetchImpl = async () => page([node("2026-12-14T09:00:00Z", "PAID", "40.00"), node("2026-12-14T10:00:00Z", "PENDING", "500")], null);
  await assert.rejects(() => CS.syncShopifySales(founder, venture.id, { env, fetchImpl, now: NOW }), (e: any) => e.status === 403);
  await assert.rejects(() => CS.syncShopifySales(admin, venture.id, { env: { ...env, PARTNERS_SYNC_SHOPIFY: "0" }, fetchImpl, now: NOW }), (e: any) => e.status === 409);
  await assert.rejects(() => CS.syncShopifySales(admin, venture.id, { env: { ...env, SHOPIFY_VENTURE_ID: "other" }, fetchImpl, now: NOW }), (e: any) => e.status === 409);
  await assert.rejects(() => CS.syncShopifySales(admin, venture.id, { env: { ...env, SHOPIFY_ADMIN_TOKEN: "" }, fetchImpl, now: NOW }), (e: any) => e.status === 409);
  const r = await CS.syncShopifySales(admin, venture.id, { env, fetchImpl, now: NOW, days: 3 });
  assert.deepEqual([r.orders, r.revenueCents, r.days], [1, 4_000, 3]);
  const a = await AN.loadAnalytics(founder, venture.id, { kind: "SALES" });
  assert.equal(a.totals.orders, 1); assert.equal(a.totals.revenue_cents, 4_000);
  assert.match(a.source.label, /^Shopify sync \(read-only/);
  // a later sync where that day is now fully refunded supersedes with zero
  await CS.syncShopifySales(admin, venture.id, { env, fetchImpl: async () => page([node("2026-12-14T09:00:00Z", "REFUNDED", "40.00")], null), now: NOW, days: 3 });
  assert.equal((await AN.loadAnalytics(founder, venture.id, { kind: "SALES" })).totals.revenue_cents, 0);
  // never touches the settlement ledger or invoices
  assert.equal(await P.ledgerEntry.count(), 0);
  assert.ok(await P.auditEvent.findFirst({ where: { action: "shopify.synced" } }));
  const err = await CS.syncShopifySales(admin, venture.id, { env, fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }), now: NOW }).catch((e: any) => e);
  assert.equal(err.status, 502); assert.equal(JSON.stringify(err.message).includes("shpat_"), false);
});

test("fallback: CSV sales import and manual entry still work; adapter list is honest (ready ≠ connected)", async () => {
  const bad = await AN.importMetrics(admin, venture.id, "SALES", "CSV", { csv: "date,channel,orders,revenue\n2026-12-01,etsy,3,abc\n", fileName: "x.csv" });
  assert.equal(bad.ok, false);
  const good = await AN.importMetrics(admin, venture.id, "SALES", "CSV", { csv: "date,channel,orders,revenue\n2026-12-01,etsy,3,120.50\n", fileName: "x.csv" });
  assert.equal(good.ok, true);
  const list = AD.adapterStatuses({ ...env, SHOPIFY_VENTURE_ID: "v" });
  const shop = list.find((x: any) => x.id === "shopify");
  assert.equal(shop.state, "ready"); assert.equal(shop.connected, false);
  for (const id of ["meta", "tiktok", "courier"]) assert.notEqual(list.find((x: any) => x.id === id).state, "ready");
  assert.equal(AD.adapterStatuses({}).find((x: any) => x.id === "shopify").state, "no_credentials");
});

test("tenant binding: a store is pinned to its venture; another store or another venture is refused; never a cash receipt", async () => {
  const fetchImpl = async () => page([node("2026-12-14T09:00:00Z", "PAID", "40.00")], null);
  const v2 = await P.venture.create({ data: { name: "Second", isDemo: true, accessState: "ACTIVE" } });
  // same store, second venture: refused (data stays with the first venture)
  await assert.rejects(() => CS.syncShopifySales(admin, v2.id, { env: { ...env, SHOPIFY_VENTURE_ID: v2.id }, fetchImpl, now: NOW }), (e: any) => e.status === 409 && /different venture/.test(e.message));
  // same venture, different store: refused
  await assert.rejects(() => CS.syncShopifySales(admin, venture.id, { env: { ...env, SHOPIFY_STORE_DOMAIN: "other-store.myshopify.com" }, fetchImpl, now: NOW }), (e: any) => e.status === 409 && /different Shopify store/.test(e.message));
  assert.equal(await P.metricPoint.count({ where: { ventureId: v2.id } }), 0);
  assert.equal((await P.auditEvent.findFirst({ where: { action: "shopify.synced" } })).meta.domain, "demo-store.myshopify.com");
  // imported sales are analytics only: no ledger entries, and no settlement input
  assert.equal(await P.ledgerEntry.count(), 0);
  assert.equal(await P.metricPoint.count({ where: { ventureId: venture.id, kind: "SALES", channel: "shopify" } }) > 0, true);
});
