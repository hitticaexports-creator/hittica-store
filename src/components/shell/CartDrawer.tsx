"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, X } from "lucide-react";
import Overlay from "@/components/ui/Overlay";
import ProductImage from "@/components/ui/ProductImage";
import { btnPrimary, Eyebrow } from "@/components/ui/atoms";
import CouponForm from "@/components/cart/CouponForm";
import { cart, cartCount, cartSubtotal, couponDiscount, useCart } from "@/lib/client/cart";
import { useMoney } from "@/lib/client/currency";
import { ui, useUI } from "@/lib/client/ui";
import { useStoreSettings } from "@/components/shell/SettingsProvider";

export default function CartDrawer() {
  const open = useUI((s) => s.cartOpen);
  const lines = useCart((s) => s.lines);
  const coupon = useCart((s) => s.coupon);

  const { format, convert, formatMinor } = useMoney();
  const { freeShippingThreshold: FREE_SHIPPING_THRESHOLD } = useStoreSettings();

  const subtotal = cartSubtotal(lines);
  // Converted per line so the bag matches checkout to the cent.
  const subtotalMinor = lines.reduce((n, l) => n + convert(l.price) * l.quantity, 0);
  const discountMinor =
    coupon?.discountType === "FIXED"
      ? Math.min(convert(coupon.value), subtotalMinor)
      : couponDiscount(coupon, subtotalMinor);
  const totalMinor = subtotalMinor - discountMinor;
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
                You are <span className="text-cognac">{format(remaining)}</span> from complimentary shipping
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
                        {formatMinor(convert(l.price) * l.quantity)}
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
              <dd className="tabular-nums">{formatMinor(subtotalMinor)}</dd>
            </div>
            {discountMinor > 0 && (
              <div className="flex justify-between text-cognac">
                <dt>Discount · {coupon?.code}</dt>
                <dd className="tabular-nums">−{formatMinor(discountMinor)}</dd>
              </div>
            )}
            <div className="flex justify-between text-taupe">
              <dt>Shipping</dt>
              <dd>{remaining > 0 ? "Calculated at checkout" : "Complimentary"}</dd>
            </div>
            <div className="flex justify-between border-t border-hairline pt-3 font-serif text-2xl">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatMinor(totalMinor)}</dd>
            </div>
          </dl>
          <Link href="/checkout" onClick={ui.closeCart} className={`${btnPrimary} mt-6 w-full`}>
            Proceed to checkout
          </Link>
        </footer>
      )}
    </Overlay>
  );
}
