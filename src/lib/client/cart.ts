"use client";

import { createStore } from "./createStore";

export interface CartLine {
  /** variant id — unique per color × size */
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  image: string;
  color: string;
  size: string;
  price: number;
  quantity: number;
  /** stock at time of adding; caps quantity */
  maxQty: number;
}

export interface AppliedCoupon {
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  value: number;
}

interface CartState {
  lines: CartLine[];
  coupon: AppliedCoupon | null;
}

export const cartStore = createStore<CartState>({ lines: [], coupon: null }, "hittica.cart.v1");

export const useCart = cartStore.useStore;

export const cart = {
  add(line: Omit<CartLine, "quantity">, quantity = 1) {
    cartStore.set((s) => {
      const existing = s.lines.find((l) => l.variantId === line.variantId);
      if (existing) {
        return {
          ...s,
          lines: s.lines.map((l) =>
            l.variantId === line.variantId
              ? { ...l, maxQty: line.maxQty, quantity: Math.min(l.quantity + quantity, line.maxQty) }
              : l,
          ),
        };
      }
      return { ...s, lines: [...s.lines, { ...line, quantity: Math.min(quantity, line.maxQty) }] };
    });
  },
  setQuantity(variantId: string, quantity: number) {
    cartStore.set((s) => ({
      ...s,
      lines: s.lines
        .map((l) =>
          l.variantId === variantId ? { ...l, quantity: Math.max(0, Math.min(quantity, l.maxQty)) } : l,
        )
        .filter((l) => l.quantity > 0),
    }));
  },
  remove(variantId: string) {
    cartStore.set((s) => ({ ...s, lines: s.lines.filter((l) => l.variantId !== variantId) }));
  },
  applyCoupon(coupon: AppliedCoupon | null) {
    cartStore.set((s) => ({ ...s, coupon }));
  },
  clear() {
    cartStore.set({ lines: [], coupon: null });
  },
};

export function cartSubtotal(lines: CartLine[]) {
  return lines.reduce((n, l) => n + l.price * l.quantity, 0);
}

export function cartCount(lines: CartLine[]) {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function couponDiscount(coupon: AppliedCoupon | null, subtotal: number) {
  if (!coupon || subtotal <= 0) return 0;
  const raw =
    coupon.discountType === "PERCENTAGE"
      ? Math.round((subtotal * coupon.value) / 100)
      : coupon.value;
  return Math.min(raw, subtotal);
}
