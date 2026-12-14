import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Suspense } from "react";
import { RevenueTrend, SalesByCategory } from "@/components/admin/dashboard/charts";
import { PageHeader, Pill, SectionTitle, Skeleton, td, th } from "@/components/admin/ui";
import { getDashboardData } from "@/lib/admin/queries";
import { LOW_STOCK } from "@/lib/admin/constants";
import { CURRENCIES, formatMoney, isCurrencyCode } from "@/lib/currency";

/** Whole dollars for headline figures. */
const wholeUsd = (cents: number) => formatMoney(Math.round(cents / 100) * 100);

export const metadata: Metadata = { title: "Dashboard" };

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

function Figure({
  label,
  value,
  note,
  href,
  hero = false,
}: {
  label: string;
  value: string;
  note?: React.ReactNode;
  href?: string;
  hero?: boolean;
}) {
  const body = (
    <>
      <p className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">{label}</p>
      <p className={`mt-4 font-sans font-light leading-none tracking-tight text-ink ${hero ? "text-[3.25rem]" : "text-[2.25rem]"}`}>
        {value}
      </p>
      {note && <div className="mt-3 text-xs text-taupe">{note}</div>}
    </>
  );
  const cls = "block px-5 py-7 md:px-7";
  return href ? (
    <Link href={href} className={`${cls} group transition-colors hover:bg-stone/40`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

async function Dashboard() {
  const d = await getDashboardData();
  const delta = d.prev30Usd ? Math.round(((d.last30Usd - d.prev30Usd) / d.prev30Usd) * 100) : null;
  const maxCurrency = Math.max(1, ...d.byCurrency.map((c) => c.usd));

  return (
    <div className="space-y-14">
      {/* Figures */}
      <section aria-label="Key figures" className="grid grid-cols-1 border-y border-hairline sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] [&>*]:border-hairline max-sm:[&>*+*]:border-t sm:[&>*]:border-b xl:[&>*]:border-b-0 xl:[&>*+*]:border-l sm:max-xl:[&>*:nth-child(even)]:border-l">
        <Figure
          hero
          label="Total revenue · USD"
          value={wholeUsd(d.revenueUsd)}
          note={
            delta === null ? (
              "Normalized from every paid currency"
            ) : (
              <span className="inline-flex items-center gap-1">
                {delta >= 0 ? (
                  <ArrowUpRight className="size-3.5 text-ink" strokeWidth={1.5} />
                ) : (
                  <ArrowDownRight className="size-3.5 text-cognac" strokeWidth={1.5} />
                )}
                <span className={delta >= 0 ? "text-ink" : "text-cognac"}>
                  {delta >= 0 ? "+" : "−"}
                  {Math.abs(delta)}%
                </span>
                last 30 days vs previous 30
              </span>
            )
          }
        />
        <Figure
          label="Total orders"
          value={d.placedOrders.toLocaleString("en-US")}
          href="/admin/orders"
          note={
            <>
              {d.toFulfil} to fulfil
              {d.awaitingPayment > 0 && ` · ${d.awaitingPayment} awaiting payment`}
            </>
          }
        />
        <Figure label="Average order" value={wholeUsd(d.aovUsd)} note={`Across ${d.revenueOrders} paid orders`} />
        <Figure
          label="Active tickets"
          value={String(d.tickets.active)}
          href="/admin/support"
          note={
            <>
              {d.tickets.open} open{d.tickets.urgent > 0 && <span className="text-cognac"> · {d.tickets.urgent} urgent</span>}
            </>
          }
        />
        <Figure
          label="Low stock"
          value={String(d.lowStock.count)}
          href="/admin/products?stock=low"
          note={
            <>
              variants with {LOW_STOCK === 1 ? "1 or none" : `≤ ${LOW_STOCK}`} left{d.lowStock.soldOut > 0 && <span className="text-cognac"> · {d.lowStock.soldOut} sold out</span>}
            </>
          }
        />
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-14 xl:grid-cols-[1.7fr_1fr]">
        <RevenueTrend data={d.trend} />
        <SalesByCategory data={d.byCategory} />
      </div>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-[1.7fr_1fr]">
        {/* Recent orders */}
        <section className="min-w-0">
          <SectionTitle
            action={
              <Link href="/admin/orders" className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.26em] text-cognac">
                All orders <ArrowRight className="size-3" strokeWidth={1.5} />
              </Link>
            }
          >
            Recent orders
          </SectionTitle>
          <div className="mt-5 overflow-x-auto border-y border-hairline" data-lenis-prevent>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-hairline">
                <tr>
                  <th className={th}>Order</th>
                  <th className={th}>Client</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {d.recent.map((o) => (
                  <tr key={o.id} className="transition-colors hover:bg-stone/30">
                    <td className={td}>
                      <Link href={`/admin/orders/${o.id}`} className="font-display text-xs tracking-[0.12em] text-ink hover:text-cognac">
                        {o.orderNumber}
                      </Link>
                      <span className="block text-xs text-taupe">{dateFmt.format(new Date(o.createdAt))}</span>
                    </td>
                    <td className={`${td} max-w-[220px] truncate text-taupe`}>{o.email}</td>
                    <td className={td}>
                      <Pill status={o.status} />
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{formatMoney(o.total, o.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-14">
          {/* Currency breakdown */}
          <section>
            <SectionTitle>Revenue by currency</SectionTitle>
            <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
              {d.byCurrency.map((c) => (
                <li key={c.currency} className="py-3.5">
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <span>
                      <span className="font-display text-xs tracking-[0.2em]">{c.currency}</span>
                      <span className="ml-2 text-xs text-taupe">
                        {isCurrencyCode(c.currency) ? CURRENCIES[c.currency].name : ""} · {c.orders}
                      </span>
                    </span>
                    <span className="tabular-nums">{formatMoney(c.native, c.currency)}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="h-1 flex-1 rounded-full bg-stone">
                      <span className="block h-full rounded-full bg-brass" style={{ width: `${(c.usd / maxCurrency) * 100}%` }} />
                    </span>
                    <span className="w-20 text-right text-xs tabular-nums text-taupe">≈ {formatMoney(c.usd)}</span>
                  </div>
                </li>
              ))}
              {d.byCurrency.length === 0 && <li className="py-4 text-sm text-taupe">No paid orders yet.</li>}
            </ul>
          </section>

          {/* Low stock */}
          <section>
            <SectionTitle
              action={
                <Link href="/admin/products?stock=low" className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.26em] text-cognac">
                  Review <ArrowRight className="size-3" strokeWidth={1.5} />
                </Link>
              }
            >
              Low stock alerts
            </SectionTitle>
            <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
              {d.lowStock.items.map((v) => (
                <li key={v.id}>
                  <Link href={`/admin/products/${v.productId}`} className="flex items-center justify-between gap-4 py-3 text-sm hover:text-cognac">
                    <span className="min-w-0">
                      <span className="block truncate">{v.product}</span>
                      <span className="text-xs text-taupe">
                        {v.color}
                        {v.size !== "One Size" ? ` · ${v.size}` : ""}
                      </span>
                    </span>
                    <span className={`shrink-0 font-display text-[10px] uppercase tracking-[0.22em] ${v.stock === 0 ? "text-cognac" : "text-ink"}`}>
                      {v.stock === 0 ? "Sold out" : `${v.stock} left`}
                    </span>
                  </Link>
                </li>
              ))}
              {d.lowStock.items.length === 0 && <li className="py-4 text-sm text-taupe">Every variant is well stocked.</li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <>
      <PageHeader eyebrow="Atelier office" title="The" italic="ledger" description="Revenue, orders and stock across every currency, normalized to USD at each order's house rate." />
      <div className="mt-10">
        <Suspense fallback={<Skeleton className="h-[640px]" />}>
          <Dashboard />
        </Suspense>
      </div>
    </>
  );
}
