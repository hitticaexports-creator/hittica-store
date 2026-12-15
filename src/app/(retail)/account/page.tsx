import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Suspense } from "react";
import { StatusPill } from "@/components/account/OrderTimeline";
import { getAccountOverview } from "@/lib/account";
import { CATALOGUE_PREPARATION } from "@/lib/catalogue-access";
import { formatPrice } from "@/lib/format";

const pieces = (items: { quantity: number }[]) => {
  const n = items.reduce((t, i) => t + i.quantity, 0);
  return `${n} ${n === 1 ? "piece" : "pieces"}`;
};

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

async function Overview() {
  const { user, orders, orderCount, addressCount, openTickets } = await getAccountOverview();
  const first = (user.name ?? "").split(" ")[0] || "there";

  const stats = [
    { label: "Orders", value: orderCount, href: "/account/orders" },
    { label: "Saved addresses", value: addressCount, href: "/account/addresses" },
    { label: "Open tickets", value: openTickets, href: "/account/support" },
  ];

  return (
    <>
      <h1 className="font-serif text-[clamp(3rem,7vw,6rem)] font-light leading-[0.9]">
        Hello, <em className="text-cognac">{first}.</em>
      </h1>
      <p className="mt-4 text-sm text-taupe">{user.email}</p>
      {(user.role === "CATALOGUE_STAFF" || user.role === "ADMIN") && (
        <Link href={CATALOGUE_PREPARATION} className="mt-6 inline-block text-sm text-cognac underline underline-offset-4">
          Listing Preparation
        </Link>
      )}

      <dl className="mt-14 grid grid-cols-3 border-y border-hairline">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group border-r border-hairline px-2 py-8 last:border-r-0 sm:px-6">
            <dt className="font-display text-[9px] uppercase tracking-[0.3em] text-taupe sm:text-[10px]">{s.label}</dt>
            <dd className="mt-3 font-serif text-5xl font-light group-hover:text-cognac">{s.value}</dd>
          </Link>
        ))}
      </dl>

      <section aria-labelledby="recent-title" className="mt-16">
        <div className="flex items-end justify-between">
          <h2 id="recent-title" className="font-serif text-3xl">Recent orders</h2>
          <Link href="/account/orders" className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac">
            All orders
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="mt-8 text-sm text-taupe">
            No orders yet. <Link href="/shop" className="text-cognac underline underline-offset-4">Explore the collection</Link>
          </p>
        ) : (
          <ul className="mt-8 divide-y divide-hairline border-y border-hairline">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="group flex flex-wrap items-center gap-x-8 gap-y-2 py-6">
                  <span className="font-display text-xs tracking-[0.2em]">{o.orderNumber}</span>
                  <span className="text-sm text-taupe">{fmt.format(o.createdAt)}</span>
                  <span className="text-sm text-taupe">
                    {pieces(o.items)}
                  </span>
                  <StatusPill status={o.status} />
                  <span className="ml-auto flex items-center gap-3 font-display text-sm tabular-nums">
                    {formatPrice(o.total, o.currency)}
                    <ArrowUpRight className="size-4 text-taupe group-hover:text-cognac" strokeWidth={1.25} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse bg-stone/50" />}>
      <Overview />
    </Suspense>
  );
}
