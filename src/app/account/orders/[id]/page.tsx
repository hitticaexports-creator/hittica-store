import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Suspense } from "react";
import OrderTimeline, { StatusPill } from "@/components/account/OrderTimeline";
import ProductImage from "@/components/ui/ProductImage";
import { getOrder } from "@/lib/account";
import { formatPrice } from "@/lib/format";

const fmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

type Address = { name?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string };

async function OrderDetail({ params }: { params: PageProps<"/account/orders/[id]">["params"] }) {
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();
  const addr = (order.shippingAddress ?? {}) as Address;

  return (
    <>
      <Link href="/account/orders" className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-bone/50 hover:text-gold">
        <ArrowLeft className="size-3.5" strokeWidth={1.25} /> All orders
      </Link>
      <div className="mt-8 flex flex-wrap items-end gap-x-6 gap-y-3">
        <h1 className="font-serif text-[clamp(2.5rem,5vw,4.5rem)] font-light leading-none">{order.orderNumber}</h1>
        <StatusPill status={order.status} />
      </div>
      <p className="mt-3 text-sm text-bone/45">Placed {fmt.format(order.createdAt)}</p>

      <div className="mt-14 grid grid-cols-1 gap-14 xl:grid-cols-[1fr_340px]">
        <div>
          <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/45">Pieces</h2>
          <ul className="mt-5 divide-y divide-bone/10 border-y border-bone/10">
            {order.items.map((it) => (
              <li key={it.id} className="flex gap-5 py-5">
                <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden bg-espresso/30">
                  <ProductImage src={it.image ?? ""} alt={it.name} fill sizes="80px" className="object-cover" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="font-serif text-xl">{it.name}</p>
                  <p className="mt-1 text-xs text-bone/50">
                    {[it.color, it.size !== "One Size" ? it.size : null].filter(Boolean).join(" · ")} · Qty {it.quantity}
                  </p>
                  <p className="mt-auto font-display text-sm tabular-nums">{formatPrice(it.unitPrice * it.quantity)}</p>
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-6 max-w-sm space-y-2 text-sm">
            <div className="flex justify-between text-bone/55"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
            {order.discount > 0 && (
              <div className="flex justify-between text-gold"><dt>Discount{order.coupon ? ` · ${order.coupon.code}` : ""}</dt><dd>−{formatPrice(order.discount)}</dd></div>
            )}
            <div className="flex justify-between text-bone/55"><dt>Shipping</dt><dd>{order.shipping ? formatPrice(order.shipping) : "Complimentary"}</dd></div>
            {order.tax > 0 && <div className="flex justify-between text-bone/55"><dt>Tax</dt><dd>{formatPrice(order.tax)}</dd></div>}
            <div className="flex justify-between border-t border-bone/10 pt-3 font-serif text-2xl"><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
          </dl>
        </div>

        <aside className="space-y-12">
          <section>
            <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/45">Tracking</h2>
            <div className="mt-6">
              <OrderTimeline
                status={order.status}
                createdAt={order.createdAt}
                updatedAt={order.updatedAt}
                trackingNumber={order.trackingNumber}
              />
            </div>
          </section>
          <section>
            <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/45">Shipping to</h2>
            <address className="mt-4 text-sm not-italic leading-relaxed text-bone/70">
              {addr.name}<br />
              {addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}<br />
              {addr.city}{addr.state ? `, ${addr.state}` : ""} {addr.postalCode}<br />
              {addr.country}
            </address>
          </section>
          <Link
            href={`/account/support?order=${order.id}`}
            className="inline-block font-display text-[10px] uppercase tracking-[0.3em] text-gold underline underline-offset-8"
          >
            Need help with this order?
          </Link>
        </aside>
      </div>
    </>
  );
}

export default function OrderPage(props: PageProps<"/account/orders/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse bg-bone/[0.02]" />}>
      <OrderDetail params={props.params} />
    </Suspense>
  );
}
