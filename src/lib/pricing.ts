/*
 * Order pricing — one pure function shared by the checkout UI (live display)
 * and the server (authoritative charge), so both always agree.
 */
import { convertCents, type CurrencyCode } from "@/lib/currency";

export const SHIPPING_METHODS = {
  STANDARD: {
    key: "STANDARD",
    label: "Standard",
    eta: "4–6 business days",
    /** USD cents */
    price: 1500,
    /** Complimentary once the bag reaches the free-shipping threshold. */
    freeOverThreshold: true,
  },
  EXPRESS: {
    key: "EXPRESS",
    label: "Express",
    eta: "1–2 business days",
    price: 3500,
    freeOverThreshold: false,
  },
} as const;

export type ShippingMethod = keyof typeof SHIPPING_METHODS;

export function isShippingMethod(v: unknown): v is ShippingMethod {
  return v === "STANDARD" || v === "EXPRESS";
}

export interface PricingLine {
  /** USD cents */
  price: number;
  quantity: number;
}

export interface PricingCoupon {
  discountType: "PERCENTAGE" | "FIXED";
  /** PERCENTAGE: 1–100, FIXED: USD cents */
  value: number;
}

export interface Totals {
  currency: CurrencyCode;
  rate: number;
  /** Per-line unit price in `currency` minor units (same order as input). */
  unitPrices: number[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  /** Pre-discount bag value in USD cents (drives free shipping). */
  usdSubtotal: number;
  freeShipping: boolean;
}

/** USD shipping price for a method at a given USD subtotal and free-shipping threshold (USD cents). */
export function shippingUsd(method: ShippingMethod, usdSubtotal: number, freeShippingThreshold: number): number {
  const m = SHIPPING_METHODS[method];
  return m.freeOverThreshold && usdSubtotal >= freeShippingThreshold ? 0 : m.price;
}

export function computeTotals(input: {
  lines: PricingLine[];
  coupon: PricingCoupon | null;
  method: ShippingMethod;
  currency: CurrencyCode;
  rate: number;
  /** USD cents — from store settings */
  freeShippingThreshold: number;
}): Totals {
  const { lines, coupon, method, currency, rate, freeShippingThreshold } = input;
  const usdSubtotal = lines.reduce((n, l) => n + l.price * l.quantity, 0);
  // Convert per unit, then multiply — so each line, and their sum, match what is displayed.
  const unitPrices = lines.map((l) => convertCents(l.price, rate));
  const subtotal = unitPrices.reduce((n, p, i) => n + p * lines[i].quantity, 0);

  let discount = 0;
  if (coupon && subtotal > 0) {
    discount =
      coupon.discountType === "PERCENTAGE"
        ? Math.round((subtotal * coupon.value) / 100)
        : convertCents(coupon.value, rate);
    discount = Math.min(discount, subtotal);
  }

  const shipUsd = shippingUsd(method, usdSubtotal, freeShippingThreshold);
  const shipping = convertCents(shipUsd, rate);
  return {
    currency,
    rate,
    unitPrices,
    subtotal,
    discount,
    shipping,
    total: subtotal - discount + shipping,
    usdSubtotal,
    freeShipping: usdSubtotal >= freeShippingThreshold,
  };
}
