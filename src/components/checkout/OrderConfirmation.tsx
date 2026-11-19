"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Clock } from "lucide-react";
import { useEffect } from "react";
import ProductImage from "@/components/ui/ProductImage";
import { btnGhost, btnPrimary, Eyebrow } from "@/components/ui/atoms";
import { cart } from "@/lib/client/cart";
import { countryName } from "@/lib/countries";
import { formatMoney } from "@/lib/currency";
import { isShippingMethod, SHIPPING_METHODS } from "@/lib/pricing";

export interface ConfirmationData {
  id: string;
  orderNumber: string;
  email: string;
  status: "paid" | "pending" | "failed";
  provider: "STRIPE" | "PAYPAL" | "DEMO" | null;
  currency: string;
  exchangeRate: number;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode: string | null;
  shippingMethod: string | null;
  createdAt: string;
  address: {
    name: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string | null;
    postalCode: string;
    country: string;
  };
  items: {
    id: string;
    name: string;
    image: string | null;
    color: string | null;
    size: string | null;
    quantity: number;
    lineTotal: number;
  }[];
  isOwner: boolean;
}

const ease = [0.22, 1, 0.36, 1] as const;

const PROVIDER_LABEL: Record<string, string> = {
  STRIPE: "Card · Stripe",
  PAYPAL: "PayPal",
  DEMO: "Demo checkout (no charge)",
};

/** Clears the bag once per paid order (survives refreshes without wiping a new bag). */
function useClearCartOnce(orderNumber: string, paid: boolean) {
  useEffect(() => {
    if (!paid) return;
    const key = `hittica.cleared.${orderNumber}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      /* storage unavailable — still clear */
    }
    cart.clear();
  }, [orderNumber, paid]);
}

/** Hand-drawn brass seal with a cognac check — draws itself in. */
function Seal({ pending }: { pending: boolean }) {
  const reduce = useReducedMotion();
  const draw = (delay: number, duration = 1.1) =>
    reduce
      ? { initial: { pathLength: 1, opacity: 1 }, animate: { pathLength: 1, opacity: 1 } }
      : {
          initial: { pathLength: 0, opacity: 0 },
          animate: { pathLength: 1, opacity: 1 },
          transition: { pathLength: { delay, duration, ease }, opacity: { delay, duration: 0.01 } },
        };
  return (
    <motion.div
      initial={reduce ? false : { scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.9, ease }}
      className="relative mx-auto size-32 md:size-40"
    >
      <svg viewBox="0 0 120 120" className="size-full" aria-hidden>
        {/* outer stitched ring */}
        <motion.circle cx="60" cy="60" r="56" fill="none" className="stroke-brass" strokeWidth="0.75" strokeDasharray="2 3" {...draw(0.1, 1.4)} />
        <motion.circle cx="60" cy="60" r="48" fill="none" className="stroke-brass" strokeWidth="1" {...draw(0.3, 1.2)} />
        {pending ? (
          <motion.path d="M60 36 V60 L74 70" fill="none" className="stroke-cognac" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...draw(1.1, 0.7)} />
        ) : (
          <motion.path d="M41 61 L54 74 L81 46" fill="none" className="stroke-cognac" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" {...draw(1.1, 0.7)} />
        )}
      </svg>
      {!reduce && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border border-brass/50"
          initial={{ scale: 1, opacity: 0.8 }}
          animate={{ scale: 1.6, opacity: 0 }}
          transition={{ delay: 1.6, duration: 1.6, ease }}
        />
      )}
    </motion.div>
  );
}

export default function OrderConfirmation({ order }: { order: ConfirmationData }) {
  const reduce = useReducedMotion();
  const paid = order.status === "paid";
  useClearCartOnce(order.orderNumber, paid);

  const money = (n: number) => formatMoney(n, order.currency);
  const firstName = order.address.name.split(" ")[0] || "";
  const method = isShippingMethod(order.shippingMethod) ? SHIPPING_METHODS[order.shippingMethod] : null;
  const rise = (delay: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 28 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.9, ease } };

  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-28 pt-28 md:px-10 md:pt-36">
      {/* Hero */}
      <section className="text-center">
        <Seal pending={!paid} />
        <motion.div {...rise(0.5)}>
          <Eyebrow className="mt-10">{paid ? "Order confirmed" : order.status === "failed" ? "Payment not completed" : "Payment processing"}</Eyebrow>
        </motion.div>
        <motion.h1
          {...rise(0.65)}
          className="mx-auto mt-6 max-w-3xl font-serif text-[clamp(3rem,8vw,6.5rem)] font-light leading-[0.92]"
        >
          {paid ? (
            firstName ? (
              <>
                Merci, <em className="text-cognac">{firstName}.</em>
              </>
            ) : (
              <em className="text-cognac">Merci.</em>
            )
          ) : order.status === "failed" ? (
            <>This order was not paid.</>
          ) : (
            <>
              One <em className="text-cognac">moment.</em>
            </>
          )}
        </motion.h1>
        <motion.p {...rise(0.8)} className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-taupe md:text-base">
          {paid ? (
            <>
              Your pieces are being prepared in the atelier. A confirmation is on its way to{" "}
              <span className="text-ink">{order.email}</span>.
            </>
          ) : order.status === "failed" ? (
            <>No payment was taken and your bag is unchanged. You can return to checkout and try again.</>
          ) : (
            <>Your payment is still being confirmed by the bank. This page will reflect the result once it clears.</>
          )}
        </motion.p>

        <motion.div {...rise(0.95)} className="mt-12 inline-flex flex-col items-center">
          <span className="font-display text-[10px] uppercase tracking-[0.4em] text-taupe">Order number</span>
          <span className="mt-3 font-serif text-4xl tracking-wide md:text-5xl" aria-label={`Order number ${order.orderNumber}`}>
            {order.orderNumber.split("").map((ch, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={reduce ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ delay: 1.05 + i * 0.05, duration: 0.6, ease }}
              >
                {ch}
              </motion.span>
            ))}
          </span>
          <motion.span
            className="mt-4 h-px w-full origin-center bg-brass"
            initial={reduce ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 1.4, duration: 1, ease }}
          />
        </motion.div>
      </section>

      {/* Details */}
      <motion.section
        {...rise(1.3)}
        className="mt-24 grid gap-14 border-t border-hairline pt-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-20"
      >
        <div>
          <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">The pieces</h2>
          <ul className="mt-6 divide-y divide-hairline border-y border-hairline">
            {order.items.map((it, i) => (
              <motion.li
                key={it.id}
                initial={reduce ? false : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 1.5 + i * 0.1, duration: 0.7, ease }}
                className="flex gap-5 py-5"
              >
                <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden bg-stone shadow-studio md:w-24">
                  <ProductImage src={it.image ?? ""} alt={it.name} fill sizes="96px" className="object-cover" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="font-serif text-xl leading-tight md:text-2xl">{it.name}</p>
                  <p className="mt-1 text-xs text-taupe">
                    {[it.color, it.size && it.size !== "One Size" ? it.size : null].filter(Boolean).join(" · ")} · Qty{" "}
                    {it.quantity}
                  </p>
                  <p className="mt-auto font-display text-sm tabular-nums tracking-[0.08em]">{money(it.lineTotal)}</p>
                </div>
              </motion.li>
            ))}
          </ul>

          <dl className="mt-8 max-w-sm space-y-2 text-sm">
            <div className="flex justify-between text-taupe">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{money(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-cognac">
                <dt>Discount{order.couponCode ? ` · ${order.couponCode}` : ""}</dt>
                <dd className="tabular-nums">−{money(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-taupe">
              <dt>Shipping{method ? ` · ${method.label}` : ""}</dt>
              <dd className="tabular-nums">{order.shipping ? money(order.shipping) : "Complimentary"}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-hairline pt-4">
              <dt className="font-serif text-2xl">{paid ? "Paid" : "Total"}</dt>
              <dd className="font-serif text-3xl tabular-nums">
                <span className="mr-2 font-display text-[10px] tracking-[0.25em] text-taupe">{order.currency}</span>
                {money(order.total)}
              </dd>
            </div>
          </dl>
          {order.currency !== "USD" && (
            <p className="mt-3 text-[11px] text-taupe">
              Charged in {order.currency} at the house rate of 1 USD = {Number(order.exchangeRate.toFixed(4))} {order.currency}.
            </p>
          )}
        </div>

        <aside className="space-y-10">
          <div className="border border-hairline bg-cream p-6 shadow-studio">
            <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Delivering to</h2>
            <address className="mt-4 text-sm not-italic leading-relaxed text-ink/80">
              <span className="font-serif text-xl text-ink">{order.address.name}</span>
              <br />
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ""}
              <br />
              {order.address.city}
              {order.address.state ? `, ${order.address.state}` : ""} {order.address.postalCode}
              <br />
              {countryName(order.address.country)}
            </address>
            {method && (
              <p className="mt-6 flex items-center gap-3 border-t border-hairline pt-5 text-xs text-taupe">
                <Clock className="size-3.5 text-cognac" strokeWidth={1.25} />
                {method.label} · arrives in {method.eta}
              </p>
            )}
            {order.provider && (
              <p className="mt-3 text-xs text-taupe">Payment · {PROVIDER_LABEL[order.provider] ?? order.provider}</p>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {order.status === "failed" ? (
              <Link href="/checkout" className={btnPrimary}>
                Return to checkout <ArrowRight className="size-3.5" strokeWidth={1.25} />
              </Link>
            ) : (
              <Link href="/shop" className={btnPrimary}>
                Continue shopping <ArrowRight className="size-3.5" strokeWidth={1.25} />
              </Link>
            )}
            {order.isOwner ? (
              <Link href={`/account/orders/${order.id}`} className={btnGhost}>
                Track this order
              </Link>
            ) : (
              <Link href="/register" className={btnGhost}>
                Create an account
              </Link>
            )}
          </div>
        </aside>
      </motion.section>
    </div>
  );
}
