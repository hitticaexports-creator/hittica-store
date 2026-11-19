import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Suspense } from "react";
import { field, PageHeader, Pill, Skeleton, td, th } from "@/components/admin/ui";
import { ORDER_STATUSES, statusLabel } from "@/lib/admin/constants";
import { getAdminOrders } from "@/lib/admin/queries";
import { formatMoney } from "@/lib/currency";

export const metadata: Metadata = { title: "Orders" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

function href(params: { status?: string | null; q?: string; page?: number }) {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const s = sp.toString();
  return `/admin/orders${s ? `?${s}` : ""}`;
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  const sp = await searchParams;
  const data = await getAdminOrders({
    status: one(sp.status).toUpperCase(),
    q: one(sp.q),
    page: Number(one(sp.page)) || 1,
  });
  const all = Object.values(data.counts).reduce((n, c) => n + (c ?? 0), 0);

  return (
    <>
      <nav aria-label="Filter by status" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" data-lenis-prevent>
        <ul className="flex min-w-max gap-1 border-b border-hairline">
          {[null, ...ORDER_STATUSES].map((s) => {
            const active = data.status === s;
            const n = s ? (data.counts[s] ?? 0) : all;
            return (
              <li key={s ?? "ALL"}>
                <Link
                  href={href({ status: s, q: data.q })}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2 px-4 py-3 font-display text-[10px] uppercase tracking-[0.24em] transition-colors ${
                    active ? "text-ink" : "text-taupe hover:text-ink"
                  }`}
                >
                  {s ? statusLabel(s) : "All"}
                  <span className="font-sans text-[11px] tracking-normal text-taupe tabular-nums">{n}</span>
                  <span aria-hidden className={`absolute inset-x-3 -bottom-px h-px bg-brass transition-transform ${active ? "scale-x-100" : "scale-x-0"}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form action="/admin/orders" className="mt-5 flex flex-wrap gap-3">
        {data.status && <input type="hidden" name="status" value={data.status} />}
        <label className="relative min-w-[240px] flex-1 sm:max-w-md">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-taupe" strokeWidth={1.25} />
          <input type="search" name="q" defaultValue={data.q} placeholder="Order number, email or tracking" className={`${field} pl-9`} />
        </label>
        {data.q && (
          <Link href={href({ status: data.status })} className="self-center font-display text-[10px] uppercase tracking-[0.26em] text-cognac">
            Clear search
          </Link>
        )}
      </form>

      <p className="mt-4 text-xs text-taupe">
        {data.total} order{data.total === 1 ? "" : "s"}
        {data.q && <> matching &ldquo;{data.q}&rdquo;</>}
      </p>

      <div className="mt-3 overflow-x-auto border-y border-hairline" data-lenis-prevent>
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-hairline">
            <tr>
              <th className={th}>Order</th>
              <th className={th}>Placed</th>
              <th className={th}>Client</th>
              <th className={th}>Status</th>
              <th className={th}>Payment</th>
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {data.orders.map((o) => {
              const addr = (o.shippingAddress ?? {}) as { name?: string; city?: string; country?: string };
              return (
                <tr key={o.id} className="group relative transition-colors hover:bg-stone/30">
                  <td className={td}>
                    <Link href={`/admin/orders/${o.id}`} className="font-display text-xs tracking-[0.12em] text-ink after:absolute after:inset-0 group-hover:text-cognac">
                      {o.orderNumber}
                    </Link>
                    <span className="block text-xs text-taupe">
                      {o._count.items} item{o._count.items === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className={`${td} text-taupe`}>
                    {dateFmt.format(o.createdAt)}
                    <span className="block text-xs">{timeFmt.format(o.createdAt)}</span>
                  </td>
                  <td className={`${td} max-w-[240px]`}>
                    <span className="block truncate">{addr.name ?? "—"}</span>
                    <span className="block truncate text-xs text-taupe">{o.email}</span>
                  </td>
                  <td className={td}>
                    <Pill status={o.status} />
                    {o.trackingNumber && <span className="mt-1 block text-[11px] text-taupe">{o.trackingNumber}</span>}
                  </td>
                  <td className={td}>
                    <Pill status={o.paymentStatus} />
                    {o.paymentProvider && <span className="mt-1 block text-[11px] text-taupe">{statusLabel(o.paymentProvider)}</span>}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>
                    {formatMoney(o.total, o.currency)}
                    {o.currency !== "USD" && <span className="block text-[11px] text-taupe">{o.currency}</span>}
                  </td>
                </tr>
              );
            })}
            {data.orders.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-16 text-center text-sm text-taupe">
                  No orders here yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data.pages > 1 && (
        <nav aria-label="Pagination" className="mt-6 flex items-center justify-between text-sm">
          <span className="text-taupe">
            Page {data.page} of {data.pages}
          </span>
          <div className="flex gap-2">
            {data.page > 1 ? (
              <Link href={href({ status: data.status, q: data.q, page: data.page - 1 })} aria-label="Previous page" className="grid size-9 place-items-center border border-hairline hover:border-cognac hover:text-cognac">
                <ChevronLeft className="size-4" strokeWidth={1.25} />
              </Link>
            ) : null}
            {data.page < data.pages ? (
              <Link href={href({ status: data.status, q: data.q, page: data.page + 1 })} aria-label="Next page" className="grid size-9 place-items-center border border-hairline hover:border-cognac hover:text-cognac">
                <ChevronRight className="size-4" strokeWidth={1.25} />
              </Link>
            ) : null}
          </div>
        </nav>
      )}
    </>
  );
}

export default function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  return (
    <>
      <PageHeader eyebrow="Fulfilment" title="Orders" description="Every order in the currency it was paid in. Open one to update status, tracking and the invoice." />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[600px]" />}>
          <Orders searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
