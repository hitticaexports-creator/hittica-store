"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, Tag, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import Overlay from "@/components/ui/Overlay";
import ProductImage from "@/components/ui/ProductImage";
import { btnPrimary, Eyebrow } from "@/components/ui/atoms";
import {
  cart,
  cartCount,
  cartSubtotal,
  couponDiscount,
  useCart,
  type AppliedCoupon,
} from "@/lib/client/cart";
import { ui, useUI } from "@/lib/client/ui";
import { FREE_SHIPPING_THRESHOLD } from "@/lib/categories";
import { formatPrice } from "@/lib/format";

export default function CartDrawer() {
  const open = useUI((s) => s.cartOpen);
  const lines = useCart((s) => s.lines);
  const coupon = useCart((s) => s.coupon);

  const subtotal = cartSubtotal(lines);
  const discount = couponDiscount(coupon, subtotal);
  const total = subtotal - discount;
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progress = Math.min(1, subtotal / FREE_SHIPPING_THRESHOLD);

  return (
    <Overlay open={open} onClose={ui.closeCart} label="Shopping bag" variant="right">
      <header className="border-b border-hairline px-6 pb-6 pt-7">
        <Eyebrow>Your bag</Eyebrow>
        <h2 className="mt-3 font-serif text-3xl italic">
          {cartCount(lines)} {cartCount(lines) === 1 ? "piece" : "pieces"}
        </h2>
        {/* Free shipping progress */}
        <div className="mt-6">
          <p className="text-xs text-taupe" aria-live="polite">
            {remaining > 0 ? (
              <>
                You are <span className="text-cognac">{formatPrice(remaining)}</span> from complimentary shipping
              </>
            ) : (
              <span className="text-cognac">Complimentary worldwide shipping unlocked</span>
            )}
          </p>
          <div
            className="mt-3 h-px w-full bg-ink/10"
            role="progressbar"
            aria-label="Progress to free shipping"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <motion.div
              className="h-px origin-left bg-gradient-to-r from-cognac to-cognac"
              initial={false}
              animate={{ scaleX: progress }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6" data-lenis-prevent>
        {lines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-6 py-16 text-center">
            <p className="font-serif text-2xl italic text-ink/70">Your bag is empty.</p>
            <Link href="/shop" onClick={ui.closeCart} className={btnPrimary}>
              Explore the collection
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            <AnimatePresence initial={false}>
              {lines.map((l) => (
                <motion.li
                  key={l.variantId}
                  layout
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 30, height: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="flex gap-4 py-5"
                >
                  <Link
                    href={`/product/${l.slug}`}
                    onClick={ui.closeCart}
                    className="relative aspect-[4/5] w-24 shrink-0 overflow-hidden bg-stone"
                  >
                    <ProductImage src={l.image} alt={l.name} fill sizes="96px" className="object-cover" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-serif text-lg leading-tight">{l.name}</p>
                        <p className="mt-1 text-[11px] text-taupe">
                          {l.color}
                          {l.size !== "One Size" ? ` · ${l.size}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => cart.remove(l.variantId)}
                        aria-label={`Remove ${l.name}`}
                        className="text-taupe hover:text-cognac"
                      >
                        <X className="size-4" strokeWidth={1.25} />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex items-center border border-ink/20">
                        <button
                          type="button"
                          onClick={() => cart.setQuantity(l.variantId, l.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="grid size-8 place-items-center text-taupe hover:text-cognac"
                        >
                          <Minus className="size-3" />
                        </button>
                        <span className="w-7 text-center font-display text-xs tabular-nums">{l.quantity}</span>
                        <button
                          type="button"
                          onClick={() => cart.setQuantity(l.variantId, l.quantity + 1)}
                          disabled={l.quantity >= l.maxQty}
                          aria-label="Increase quantity"
                          className="grid size-8 place-items-center text-taupe hover:text-cognac disabled:opacity-30"
                        >
                          <Plus className="size-3" />
                        </button>
                      </div>
                      <span className="font-display text-xs tabular-nums tracking-[0.1em]">
                        {formatPrice(l.price * l.quantity)}
                      </span>
                    </div>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {lines.length > 0 && (
        <footer className="border-t border-hairline px-6 py-6">
          <CouponForm coupon={coupon} subtotal={subtotal} />
          <dl className="mt-6 space-y-2 text-sm">
            <div className="flex justify-between text-taupe">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-cognac">
                <dt>Discount · {coupon?.code}</dt>
                <dd className="tabular-nums">−{formatPrice(discount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-taupe">
              <dt>Shipping</dt>
              <dd>{remaining > 0 ? "Calculated at checkout" : "Complimentary"}</dd>
            </div>
            <div className="flex justify-between border-t border-hairline pt-3 font-serif text-2xl">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPrice(total)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className={`${btnPrimary} mt-6 w-full`}
            disabled
            title="Checkout arrives in Step 4"
          >
            Checkout — coming soon
          </button>
        </footer>
      )}
    </Overlay>
  );
}

function CouponForm({ coupon, subtotal }: { coupon: AppliedCoupon | null; subtotal: number }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setState({ busy: true, error: null });
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState({ busy: false, error: data.error ?? "Invalid code" });
        return;
      }
      cart.applyCoupon(data.coupon);
      setCode("");
      setState({ busy: false, error: null });
    } catch {
      setState({ busy: false, error: "Could not reach the server. Try again." });
    }
  }

  if (coupon) {
    return (
      <div className="flex items-center justify-between border border-cognac/30 px-4 py-3 text-xs">
        <span className="flex items-center gap-2 text-cognac">
          <Tag className="size-3.5" strokeWidth={1.25} />
          {coupon.code} · {coupon.description ?? "applied"}
        </span>
        <button type="button" onClick={() => cart.applyCoupon(null)} className="text-taupe underline underline-offset-4 hover:text-cognac">
          Remove
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="coupon" className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
        Promo code
      </label>
      <div className="mt-2 flex border-b border-ink/20 focus-within:border-cognac">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="HITTICA10"
          autoComplete="off"
          className="flex-1 bg-transparent py-2.5 text-sm uppercase tracking-[0.15em] placeholder:text-taupe/70 focus:outline-none"
          aria-describedby={state.error ? "coupon-error" : undefined}
        />
        <button
          type="submit"
          disabled={state.busy || !code.trim()}
          className="font-display text-[10px] uppercase tracking-[0.3em] text-ink hover:text-cognac disabled:text-taupe/70"
        >
          {state.busy ? "Checking…" : "Apply"}
        </button>
      </div>
      {state.error && (
        <p id="coupon-error" role="alert" className="mt-2 text-xs text-cognac">
          {state.error}
        </p>
      )}
    </form>
  );
}
