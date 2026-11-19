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
      <Link href="/account/orders" className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac">
        <ArrowLeft className="size-3.5" strokeWidth={1.25} /> All orders
      </Link>
      <div className="mt-8 flex flex-wrap items-end gap-x-6 gap-y-3">
        <h1 className="font-serif text-[clamp(2.5rem,5vw,4.5rem)] font-light leading-none">{order.orderNumber}</h1>
        <StatusPill status={order.status} />
      </div>
      <p className="mt-3 text-sm text-taupe">Placed {fmt.format(order.createdAt)}</p>

      <div className="mt-14 grid grid-cols-1 gap-14 xl:grid-cols-[1fr_340px]">
        <div>
          <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Pieces</h2>
          <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
            {order.items.map((it) => (
              <li key={it.id} className="flex gap-5 py-5">
                <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden bg-stone">
                  <ProductImage src={it.image ?? ""} alt={it.name} fill sizes="80px" className="object-cover" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="font-serif text-xl">{it.name}</p>
                  <p className="mt-1 text-xs text-taupe">
                    {[it.color, it.size !== "One Size" ? it.size : null].filter(Boolean).join(" · ")} · Qty {it.quantity}
                  </p>
                  <p className="mt-auto font-display text-sm tabular-nums">{formatPrice(it.unitPrice * it.quantity, order.currency)}</p>
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-6 max-w-sm space-y-2 text-sm">
            <div className="flex justify-between text-taupe"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal, order.currency)}</dd></div>
            {order.discount > 0 && (
              <div className="flex justify-between text-cognac"><dt>Discount{order.coupon ? ` · ${order.coupon.code}` : ""}</dt><dd>−{formatPrice(order.discount, order.currency)}</dd></div>
            )}
            <div className="flex justify-between text-taupe"><dt>Shipping</dt><dd>{order.shipping ? formatPrice(order.shipping, order.currency) : "Complimentary"}</dd></div>
            {order.tax > 0 && <div className="flex justify-between text-taupe"><dt>Tax</dt><dd>{formatPrice(order.tax, order.currency)}</dd></div>}
            <div className="flex justify-between border-t border-hairline pt-3 font-serif text-2xl"><dt>Total</dt><dd>{formatPrice(order.total, order.currency)}</dd></div>
          </dl>
        </div>

        <aside className="space-y-12">
          <section>
            <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Tracking</h2>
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
            <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Shipping to</h2>
            <address className="mt-4 text-sm not-italic leading-relaxed text-ink/70">
              {addr.name}<br />
              {addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}<br />
              {addr.city}{addr.state ? `, ${addr.state}` : ""} {addr.postalCode}<br />
              {addr.country}
            </address>
          </section>
          <Link
            href={`/account/support?order=${order.id}`}
            className="inline-block font-display text-[10px] uppercase tracking-[0.3em] text-cognac underline underline-offset-8"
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
    <Suspense fallback={<div className="h-96 animate-pulse bg-stone/50" />}>
      <OrderDetail params={props.params} />
    </Suspense>
  );
}
