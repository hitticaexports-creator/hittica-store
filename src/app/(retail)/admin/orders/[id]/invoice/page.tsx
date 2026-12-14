import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import InvoiceActions from "@/components/admin/orders/InvoiceActions";
import { Skeleton } from "@/components/admin/ui";
import { statusLabel } from "@/lib/admin/constants";
import { getAdminOrder } from "@/lib/admin/queries";
import { countryName } from "@/lib/countries";
import { formatMoney } from "@/lib/currency";

export const metadata: Metadata = { title: "Invoice" };

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

type Address = { name?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string };

function AddressBlock({ a }: { a: Address }) {
  return (
    <address className="text-sm not-italic leading-relaxed text-ink/85">
      {a.name}
      <br />
      {a.line1}
      {a.line2 ? `, ${a.line2}` : ""}
      <br />
      {a.city}
      {a.state ? `, ${a.state}` : ""} {a.postalCode}
      <br />
      {a.country ? countryName(a.country) : ""}
    </address>
  );
}

const label = "font-display text-[9px] uppercase tracking-[0.32em] text-taupe";

async function Invoice({ params }: { params: PageProps<"/admin/orders/[id]/invoice">["params"] }) {
  const { id } = await params;
  const order = await getAdminOrder(id);
  if (!order) notFound();
  const addr = (order.shippingAddress ?? {}) as Address;
  const money = (n: number) => formatMoney(n, order.currency);

  return (
    <>
      <InvoiceActions orderId={order.id} orderNumber={order.orderNumber} />

      <article className="mx-auto max-w-[820px] border border-hairline bg-cream px-8 py-12 shadow-studio sm:px-14 print:max-w-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-8 border-b border-ink/80 pb-8">
          <div>
            <p className="font-serif text-5xl font-light italic leading-none">Hittica</p>
            <p className="mt-2 font-display text-[9px] uppercase tracking-[0.42em] text-cognac">Western luxury leather</p>
          </div>
          <div className="text-right">
            <p className="font-serif text-3xl font-light">Invoice</p>
            <p className="mt-1 font-display text-xs tracking-[0.14em]">{order.orderNumber}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-8 py-8 sm:grid-cols-4">
          <div>
            <p className={label}>Issued</p>
            <p className="mt-2 text-sm">{dateFmt.format(order.createdAt)}</p>
          </div>
          <div>
            <p className={label}>Payment</p>
            <p className="mt-2 text-sm">
              {statusLabel(order.paymentStatus)}
              {order.paymentProvider ? ` · ${statusLabel(order.paymentProvider)}` : ""}
            </p>
          </div>
          <div className="col-span-2">
            <p className={label}>Billed to</p>
            <p className="mt-2 text-sm">{order.user?.name ?? addr.name}</p>
            <p className="text-sm text-taupe">{order.email}</p>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-8 border-t border-hairline py-8 sm:grid-cols-2">
          <div>
            <p className={label}>Ship to</p>
            <div className="mt-2">
              <AddressBlock a={addr} />
            </div>
          </div>
          <div>
            <p className={label}>Delivery</p>
            <p className="mt-2 text-sm">{order.shippingMethod ? statusLabel(order.shippingMethod) : "Standard"}</p>
            {order.trackingNumber && <p className="text-sm text-taupe">Tracking {order.trackingNumber}</p>}
          </div>
        </section>

        <table className="w-full border-y border-ink/80 text-sm">
          <thead>
            <tr className="border-b border-hairline text-left">
              <th className={`${label} py-3 font-normal`}>Item</th>
              <th className={`${label} py-3 text-right font-normal`}>Qty</th>
              <th className={`${label} py-3 text-right font-normal`}>Unit</th>
              <th className={`${label} py-3 text-right font-normal`}>Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {order.items.map((it) => (
              <tr key={it.id} className="break-inside-avoid">
                <td className="py-3.5 pr-4">
                  <p className="font-serif text-lg leading-tight">{it.name}</p>
                  <p className="text-xs text-taupe">
                    {[it.color, it.size && it.size !== "One Size" ? it.size : null, it.variant?.sku ?? it.product?.sku].filter(Boolean).join(" · ")}
                  </p>
                </td>
                <td className="py-3.5 text-right tabular-nums">{it.quantity}</td>
                <td className="py-3.5 text-right tabular-nums">{money(it.unitPrice)}</td>
                <td className="py-3.5 text-right tabular-nums">{money(it.unitPrice * it.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto mt-6 max-w-xs space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-taupe">Subtotal</dt>
            <dd className="tabular-nums">{money(order.subtotal)}</dd>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between">
              <dt className="text-taupe">Discount{order.coupon ? ` (${order.coupon.code})` : ""}</dt>
              <dd className="tabular-nums">−{money(order.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-taupe">Shipping</dt>
            <dd className="tabular-nums">{order.shipping ? money(order.shipping) : "Complimentary"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-taupe">Duties &amp; taxes</dt>
            <dd className="tabular-nums">{order.tax ? money(order.tax) : "Included"}</dd>
          </div>
          <div className="flex justify-between border-t border-ink/80 pt-3 font-serif text-2xl">
            <dt>Total · {order.currency}</dt>
            <dd className="tabular-nums">{money(order.total)}</dd>
          </div>
        </dl>

        <footer className="mt-14 border-t border-hairline pt-6 text-center">
          <p className="font-serif text-lg italic text-ink/80">Thank you for choosing leather made to be lived in.</p>
          <p className="mt-2 text-xs text-taupe">Questions about this invoice? Reply to your order confirmation email and quote {order.orderNumber}.</p>
        </footer>
      </article>
    </>
  );
}

export default function InvoicePage(props: PageProps<"/admin/orders/[id]/invoice">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[900px] max-w-[820px]" />}>
      <Invoice params={props.params} />
    </Suspense>
  );
}
