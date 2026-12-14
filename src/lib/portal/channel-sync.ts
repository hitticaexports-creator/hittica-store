import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, requireStaff, type Actor } from "@/lib/portal/core";
import { importMetrics } from "@/lib/portal/analytics";
import { ShopifyError, fetchDailySales, type FetchLike } from "@/lib/integrations/shopify";

/*
 * Staff-run Shopify sales sync for ONE pilot venture. Credentials are process-level (SHOPIFY_STORE_DOMAIN,
 * SHOPIFY_ADMIN_TOKEN) and belong to a single store, so the sync only runs for the venture named in
 * SHOPIFY_VENTURE_ID and only with PARTNERS_SYNC_SHOPIFY=1. Per-venture credential storage is not built.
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
  const r = await importMetrics(staff, ventureId, "SALES", "SHOPIFY", { records, fileName: `shopify ${from}..${to}` });
  if (!r.ok) throw new PortalError(`Shopify data failed validation: ${r.errors.map((e) => e.message).join(", ")}`, 422);
  await audit(prisma, { actor: staff, ventureId, action: "shopify.synced", entityType: "ImportBatch", entityId: r.batchId, meta: { from, to, days: records.length, orders: sales.reduce((n, d) => n + d.orders, 0) } });
  return { from, to, days: records.length, orders: sales.reduce((n, d) => n + d.orders, 0), revenueCents: sales.reduce((n, d) => n + d.revenueCents, 0) };
}
