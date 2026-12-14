import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Suspense } from "react";
import OrderEditor from "@/components/admin/orders/OrderEditor";
import { btnLine, Pill, SectionTitle, Skeleton } from "@/components/admin/ui";
import ProductImage from "@/components/ui/ProductImage";
import { statusLabel } from "@/lib/admin/constants";
import { getAdminOrder } from "@/lib/admin/queries";
import { countryName } from "@/lib/countries";
import { formatMoney } from "@/lib/currency";

export const metadata: Metadata = { title: "Order" };

const dateTime = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

type Address = { name?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string; phone?: string };

async function Detail({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const { id } = await params;
  const order = await getAdminOrder(id);
  if (!order) notFound();
  const addr = (order.shippingAddress ?? {}) as Address;
  const money = (n: number) => formatMoney(n, order.currency);
  const usd = order.currency !== "USD" ? formatMoney(Math.round(order.total / (order.exchangeRate || 1))) : null;

  return (
    <>
      <Link href="/admin/orders" className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac">
        <ArrowLeft className="size-3.5" strokeWidth={1.25} /> All orders
      </Link>
      <header className="mt-6 flex flex-wrap items-end justify-between gap-6 border-b border-hairline pb-8">
        <div>
          <p className="font-display text-[10px] uppercase tracking-[0.4em] text-cognac">Order</p>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <h1 className="font-serif text-[clamp(2.2rem,4vw,3.5rem)] font-light leading-none">{order.orderNumber}</h1>
            <Pill status={order.status} />
            <Pill status={order.paymentStatus} />
          </div>
          <p className="mt-3 text-sm text-taupe">Placed {dateTime.format(order.createdAt)} · updated {dateFmt.format(order.updatedAt)}</p>
        </div>
        <Link href={`/admin/orders/${order.id}/invoice`} className={btnLine}>
          <Printer className="size-3.5" strokeWidth={1.5} /> Invoice
        </Link>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-12 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-12">
          <section>
            <SectionTitle>Pieces</SectionTitle>
            <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
              {order.items.map((it) => (
                <li key={it.id} className="flex gap-5 py-5">
                  <span className="relative aspect-[4/5] w-16 shrink-0 overflow-hidden bg-stone">
                    <ProductImage src={it.image ?? ""} alt={it.name} fill sizes="64px" className="object-cover" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0">
                      {it.product ? (
                        <Link href={`/admin/products/${it.product.id}`} className="font-serif text-xl hover:text-cognac">
                          {it.name}
                        </Link>
                      ) : (
                        <p className="font-serif text-xl">{it.name}</p>
                      )}
                      <p className="mt-1 text-xs text-taupe">
                        {[it.color, it.size && it.size !== "One Size" ? it.size : null].filter(Boolean).join(" · ")}
                        {(it.variant?.sku ?? it.product?.sku) && <> · {it.variant?.sku ?? it.product?.sku}</>}
                      </p>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <p>
                        {it.quantity} × {money(it.unitPrice)}
                      </p>
                      <p className="mt-1 text-ink">{money(it.unitPrice * it.quantity)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="ml-auto mt-6 max-w-sm space-y-2 text-sm">
              <div className="flex justify-between text-taupe">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{money(order.subtotal)}</dd>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-cognac">
                  <dt>Discount{order.coupon ? ` · ${order.coupon.code}` : ""}</dt>
                  <dd className="tabular-nums">−{money(order.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-taupe">
                <dt>Shipping{order.shippingMethod ? ` · ${statusLabel(order.shippingMethod)}` : ""}</dt>
                <dd className="tabular-nums">{order.shipping ? money(order.shipping) : "Complimentary"}</dd>
              </div>
              {order.tax > 0 && (
                <div className="flex justify-between text-taupe">
                  <dt>Tax</dt>
                  <dd className="tabular-nums">{money(order.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-hairline pt-3 font-serif text-2xl">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(order.total)}</dd>
              </div>
              {usd && (
                <div className="flex justify-between text-xs text-taupe">
                  <dt>
                    ≈ USD at {order.exchangeRate} {order.currency}/USD
                  </dt>
                  <dd className="tabular-nums">{usd}</dd>
                </div>
              )}
            </dl>
          </section>

          <div className="grid gap-10 md:grid-cols-2">
            <section>
              <SectionTitle>Client</SectionTitle>
              <div className="mt-4 space-y-1 text-sm">
                <p className="text-ink">{order.user?.name ?? addr.name ?? "Guest"}</p>
                <a href={`mailto:${order.email}`} className="block text-cognac underline-offset-4 hover:underline">
                  {order.email}
                </a>
                {(order.user?.phone ?? addr.phone) && <p className="text-taupe">{order.user?.phone ?? addr.phone}</p>}
                <p className="pt-2 text-xs text-taupe">
                  {order.user
                    ? `Account since ${dateFmt.format(order.user.createdAt)} · ${order.user._count.orders} order${order.user._count.orders === 1 ? "" : "s"}`
                    : "Guest checkout"}
                </p>
              </div>
            </section>
            <section>
              <SectionTitle>Ship to</SectionTitle>
              <address className="mt-4 text-sm not-italic leading-relaxed text-ink/80">
                {addr.name}
                <br />
                {addr.line1}
                {addr.line2 ? `, ${addr.line2}` : ""}
                <br />
                {addr.city}
                {addr.state ? `, ${addr.state}` : ""} {addr.postalCode}
                <br />
                {addr.country ? countryName(addr.country) : ""}
              </address>
            </section>
            <section>
              <SectionTitle>Payment</SectionTitle>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-taupe">Provider</dt>
                  <dd>{order.paymentProvider ? statusLabel(order.paymentProvider) : "Demo / none"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-taupe">Status</dt>
                  <dd>{statusLabel(order.paymentStatus)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-taupe">Currency</dt>
                  <dd>{order.currency}</dd>
                </div>
                {order.paymentRef && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-taupe">Reference</dt>
                    <dd className="truncate font-display text-[11px] tracking-[0.06em]">{order.paymentRef}</dd>
                  </div>
                )}
              </dl>
            </section>
            {order.supportTickets.length > 0 && (
              <section>
                <SectionTitle>Support tickets</SectionTitle>
                <ul className="mt-4 space-y-2 text-sm">
                  {order.supportTickets.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3">
                      <Link href={`/admin/support?ticket=${t.id}`} className="truncate hover:text-cognac">
                        {t.subject}
                      </Link>
                      <Pill status={t.status} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        <aside className="xl:sticky xl:top-10 xl:self-start">
          <div className="border border-hairline bg-cream p-6">
            <SectionTitle>Fulfilment</SectionTitle>
            <div className="mt-5">
              <OrderEditor
                orderId={order.id}
                status={order.status}
                paymentStatus={order.paymentStatus}
                trackingNumber={order.trackingNumber}
                notes={order.notes}
              />
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

export default function AdminOrderPage(props: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[720px]" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}
