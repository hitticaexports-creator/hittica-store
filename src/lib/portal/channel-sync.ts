import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, requireStaff, type Actor } from "@/lib/portal/core";
import { importMetrics } from "@/lib/portal/analytics";
import { ShopifyError, fetchDailySales, type FetchLike } from "@/lib/integrations/shopify";

/*
 * Staff-run Shopify sales sync for ONE pilot venture. Credentials are process-level (SHOPIFY_STORE_DOMAIN,
 * SHOPIFY_ADMIN_TOKEN) and belong to a single store, so the sync only runs for the venture named in
 * SHOPIFY_VENTURE_ID and only with PARTNERS_SYNC_SHOPIFY=1. Per-venture credential storage is not built.
 *
 * Tenant binding is explicit and enforced in data, not only in env: the first sync pins the store domain to the venture
 * (recorded on its import batches); a different store for that venture, or this store appearing under another venture, is
 * refused. Imported orders are SALES ANALYTICS ONLY: they never create ledger entries and are never cleared cash receipts.
 * Settlement inputs remain staff-confirmed cash-close entries.
 */
export type SyncEnv = Record<string, string | undefined>;

export function shopifyReady(ventureId: string, env: SyncEnv = process.env): { ready: true } | { ready: false; reason: string } {
  if (!env.SHOPIFY_STORE_DOMAIN || !env.SHOPIFY_ADMIN_TOKEN) return { ready: false, reason: "Shopify credentials are not provided." };
  if (env.PARTNERS_SYNC_SHOPIFY !== "1") return { ready: false, reason: "Shopify sync is switched off (PARTNERS_SYNC_SHOPIFY)." };
  if (env.SHOPIFY_VENTURE_ID !== ventureId) return { ready: false, reason: "This venture is not the one the Shopify store is linked to." };
  return { ready: true };
}

export async function syncShopifySales(staff: Actor, ventureId: string, opts: { days?: number; env?: SyncEnv; fetchImpl?: FetchLike; now?: Date } = {}) {
  requireStaff(staff);
  const env = opts.env ?? process.env;
  const gate = shopifyReady(ventureId, env);
  if (!gate.ready) throw new PortalError(gate.reason, 409);
  const venture = await prisma.venture.findUnique({ where: { id: ventureId }, select: { currency: true } });
  if (!venture) throw new PortalError("Venture not found.", 404);
  const domain = env.SHOPIFY_STORE_DOMAIN!.trim().toLowerCase();
  const tag = `shopify ${domain} `;
  const [elsewhere, otherStore] = await Promise.all([
    prisma.importBatch.findFirst({ where: { source: "SHOPIFY", fileName: { startsWith: tag }, ventureId: { not: ventureId } }, select: { id: true } }),
    prisma.importBatch.findFirst({ where: { source: "SHOPIFY", ventureId, NOT: { fileName: { startsWith: tag } } }, select: { id: true } }),
  ]);
  if (elsewhere) throw new PortalError("This Shopify store is already linked to a different venture. Its data cannot be imported here.", 409);
  if (otherStore) throw new PortalError("This venture already has sales from a different Shopify store. Credentials are not shared between stores.", 409);
  const now = opts.now ?? new Date();
  const days = Math.min(Math.max(opts.days ?? 30, 1), 60); // 60 days = what read_orders alone can see
  const to = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10); // complete days only
  const from = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
  let sales;
  try {
    sales = await fetchDailySales({ domain: env.SHOPIFY_STORE_DOMAIN!, token: env.SHOPIFY_ADMIN_TOKEN!, currency: venture.currency, from, to, fetchImpl: opts.fetchImpl });
  } catch (e) {
    if (e instanceof ShopifyError) throw new PortalError(e.message, 502);
    throw e;
  }
  // Every day in the window is written (zeros included) so a refunded or cancelled day supersedes its earlier figure.
  const records = sales.map((d) => ({ date: d.date, channel: "shopify", orders: String(d.orders), revenue: `${Math.floor(d.revenueCents / 100)}.${String(d.revenueCents % 100).padStart(2, "0")}` }));
  const r = await importMetrics(staff, ventureId, "SALES", "SHOPIFY", { records, fileName: `${tag}${from}..${to}` });
  if (!r.ok) throw new PortalError(`Shopify data failed validation: ${r.errors.map((e) => e.message).join(", ")}`, 422);
  await audit(prisma, { actor: staff, ventureId, action: "shopify.synced", entityType: "ImportBatch", entityId: r.batchId, meta: { domain, from, to, days: records.length, orders: sales.reduce((n, d) => n + d.orders, 0) } });
  return { from, to, days: records.length, orders: sales.reduce((n, d) => n + d.orders, 0), revenueCents: sales.reduce((n, d) => n + d.revenueCents, 0) };
}
