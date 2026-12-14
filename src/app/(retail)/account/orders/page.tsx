import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Suspense } from "react";
import { StatusPill } from "@/components/account/OrderTimeline";
import ProductImage from "@/components/ui/ProductImage";
import { getOrders } from "@/lib/account";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "Orders" };

const fmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

async function OrderList() {
  const orders = await getOrders();
  if (!orders.length) {
    return (
      <p className="mt-10 text-sm text-taupe">
        You haven&apos;t placed an order yet.{" "}
        <Link href="/shop" className="text-cognac underline underline-offset-4">Start with the collection</Link>
      </p>
    );
  }
  return (
    <ul className="mt-10 space-y-5">
      {orders.map((o) => (
        <li key={o.id}>
          <Link
            href={`/account/orders/${o.id}`}
            className="group block border border-hairline p-6 transition-colors hover:border-cognac/40 sm:p-8"
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <span className="font-display text-sm tracking-[0.2em]">{o.orderNumber}</span>
              <StatusPill status={o.status} />
              <span className="text-sm text-taupe">{fmt.format(o.createdAt)}</span>
              <span className="ml-auto flex items-center gap-3 font-display tabular-nums">
                {formatPrice(o.total, o.currency)}
                <ArrowUpRight className="size-4 text-taupe group-hover:text-cognac" strokeWidth={1.25} />
              </span>
            </div>
            <div className="mt-6 flex gap-3">
              {o.items.map((it) => (
                <span key={it.id} className="relative aspect-[4/5] w-16 overflow-hidden bg-stone">
                  <ProductImage src={it.image ?? ""} alt={it.name} fill sizes="64px" className="object-cover" />
                </span>
              ))}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  return (
    <>
      <h1 className="font-serif text-[clamp(2.75rem,6vw,5rem)] font-light leading-none">
        Order <em className="text-cognac">history</em>
      </h1>
      <Suspense fallback={<div className="mt-10 h-64 animate-pulse bg-stone/50" />}>
        <OrderList />
      </Suspense>
    </>
  );
}
