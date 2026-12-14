import "server-only";

/*
 * Read-only Shopify sales ingest (Admin GraphQL API). Daily order counts and net revenue per day for ONE store, aggregated
 * from orders that are paid (or partly refunded). This feeds the portal's SALES analytics only: it is NOT a source for the
 * settlement ledger (that stays staff-confirmed cash-close records), and unpaid, voided, cancelled or fully refunded
 * orders never count.
 *
 * Contract (Shopify docs, Admin GraphQL): POST https://{shop}.myshopify.com/admin/api/{version}/graphql.json with header
 * X-Shopify-Access-Token and a JSON body { query, variables }; the orders connection is cursor-paginated (first <= 250,
 * pageInfo.hasNextPage/endCursor) and filterable with `created_at:>=…`. Without the read_all_orders scope Shopify only
 * returns the last 60 days, so the default window is 60 days. Throttling answers 429 or a THROTTLED error: reported, never
 * retried in a loop. Requires the read_orders scope. Nothing is written back to Shopify.
 */
export const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION?.trim() || "2026-01";
export const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;
const COUNTED = new Set(["PAID", "PARTIALLY_REFUNDED"]);

const QUERY = `query SalesWindow($first: Int!, $after: String, $q: String!) {
  orders(first: $first, after: $after, query: $q, sortKey: CREATED_AT) {
    edges { node { id createdAt cancelledAt displayFinancialStatus currentTotalPriceSet { shopMoney { amount currencyCode } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export class ShopifyError extends Error {}
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
export type DaySales = { date: string; orders: number; revenueCents: number };

const toCents = (amount: string) => {
  const m = /^(\d{1,12})(?:\.(\d{1,4}))?$/.exec(amount.trim());
  if (!m) throw new ShopifyError("Shopify returned an amount in an unexpected format.");
  return Number(m[1]) * 100 + Math.round(Number((m[2] ?? "").padEnd(4, "0").slice(0, 2) + "." + (m[2] ?? "").padEnd(4, "0").slice(2)) || 0);
};

export async function fetchDailySales(opts: { domain: string; token: string; currency: string; from: string; to: string; fetchImpl?: FetchLike; maxPages?: number }): Promise<DaySales[]> {
  if (!SHOP_DOMAIN.test(opts.domain)) throw new ShopifyError("The Shopify store domain must look like your-store.myshopify.com.");
  const doFetch: FetchLike = opts.fetchImpl ?? ((url, init) => fetch(url, init));
  const days = new Map<string, DaySales>();
  for (let d = new Date(`${opts.from}T00:00:00Z`); d <= new Date(`${opts.to}T00:00:00Z`); d = new Date(d.getTime() + 86_400_000)) {
    const date = d.toISOString().slice(0, 10);
    days.set(date, { date, orders: 0, revenueCents: 0 });
  }
  let after: string | null = null;
  for (let page = 0; page < (opts.maxPages ?? 40); page++) {
    const res = await doFetch(`https://${opts.domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": opts.token },
      body: JSON.stringify({ query: QUERY, variables: { first: 250, after, q: `created_at:>=${opts.from}T00:00:00Z created_at:<=${opts.to}T23:59:59Z` } }),
    });
    if (res.status === 429) throw new ShopifyError("Shopify is rate-limiting requests. Try again in a minute.");
    if (res.status === 401 || res.status === 403) throw new ShopifyError("Shopify refused the access token (check the token and the read_orders scope).");
    if (!res.ok) throw new ShopifyError(`Shopify answered HTTP ${res.status}.`);
    const body = (await res.json()) as { errors?: { message?: string; extensions?: { code?: string } }[]; data?: { orders: { edges: { node: Order }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } };
    if (body.errors?.length) throw new ShopifyError(body.errors.some((e) => e.extensions?.code === "THROTTLED") ? "Shopify throttled the request. Try again shortly." : `Shopify reported an error: ${String(body.errors[0].message ?? "unknown").slice(0, 120)}`);
    const conn = body.data?.orders;
    if (!conn) throw new ShopifyError("Shopify returned no orders data.");
    for (const { node } of conn.edges) {
      if (node.cancelledAt || !COUNTED.has(node.displayFinancialStatus)) continue;
      const money = node.currentTotalPriceSet.shopMoney;
      if (money.currencyCode !== opts.currency) throw new ShopifyError(`The store sells in ${money.currencyCode} but this venture reports in ${opts.currency}. Currency conversion is not set up, so nothing was imported.`);
      const day = days.get(node.createdAt.slice(0, 10));
      if (!day) continue; // outside the requested window (time-zone edge)
      day.orders += 1;
      day.revenueCents += toCents(money.amount);
    }
    if (!conn.pageInfo.hasNextPage) return [...days.values()];
    after = conn.pageInfo.endCursor;
  }
  throw new ShopifyError("The store has more orders in this window than one sync reads. Narrow the window or import a CSV.");
}
type Order = { id: string; createdAt: string; cancelledAt: string | null; displayFinancialStatus: string; currentTotalPriceSet: { shopMoney: { amount: string; currencyCode: string } } };
