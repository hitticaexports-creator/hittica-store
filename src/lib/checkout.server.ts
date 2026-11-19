import "server-only";
import { revalidateTag } from "next/cache";
import { scheduleEmail, sendOrderPlacedEmail } from "@/lib/order-emails.server";
import { cookies } from "next/headers";
import { randomInt } from "node:crypto";
import { getSession } from "@/lib/auth";
import { checkCoupon } from "@/lib/coupons";
import { isCurrencyCode, type CurrencyCode } from "@/lib/currency";
import { getStoreSettings } from "@/lib/settings.server";
import { isEmail, str } from "@/lib/http";
import { computeTotals, isShippingMethod, type ShippingMethod, type Totals } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/payments/stripe";

/* ───────────────────────── Input ───────────────────────── */

export interface CheckoutAddress {
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
}

export interface CheckoutRequest {
  email: string;
  address: CheckoutAddress;
  saveAddress: boolean;
  method: ShippingMethod;
  currency: CurrencyCode;
  lines: { variantId: string; quantity: number }[];
  couponCode: string | null;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

const bad = (error: string, status = 400) => ({ ok: false as const, error, status });

/** Validates an untrusted checkout payload. Prices are never read from the client. */
export function parseCheckout(body: Record<string, unknown>): Result<CheckoutRequest> {
  const email = str(body.email, 160).toLowerCase();
  if (!isEmail(email)) return bad("Please enter a valid email address.");

  const a = (body.address && typeof body.address === "object" ? body.address : {}) as Record<string, unknown>;
  const address: CheckoutAddress = {
    name: str(a.name, 80),
    line1: str(a.line1, 120),
    line2: str(a.line2, 120) || null,
    city: str(a.city, 80),
    state: str(a.state, 80) || null,
    postalCode: str(a.postalCode, 20),
    country: str(a.country, 2).toUpperCase(),
    phone: str(a.phone, 30) || null,
  };
  const missing = (["name", "line1", "city", "postalCode", "country"] as const).filter((k) => !address[k]);
  if (missing.length) return bad(`Please complete your shipping address (${missing.join(", ")}).`);
  if (!/^[A-Z]{2}$/.test(address.country)) return bad("Please choose a shipping country.");

  if (!isShippingMethod(body.method)) return bad("Please choose a shipping method.");
  if (!isCurrencyCode(body.currency)) return bad("Unsupported currency.");

  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  const merged = new Map<string, number>();
  for (const l of rawLines.slice(0, 50)) {
    if (!l || typeof l !== "object") continue;
    const variantId = str((l as Record<string, unknown>).variantId, 64);
    const q = Number((l as Record<string, unknown>).quantity);
    if (!variantId || !Number.isInteger(q) || q < 1 || q > 20) return bad("Your bag contains an invalid item.");
    merged.set(variantId, (merged.get(variantId) ?? 0) + q);
  }
  if (merged.size === 0) return bad("Your bag is empty.");

  return {
    ok: true,
    data: {
      email,
      address,
      saveAddress: body.saveAddress === true,
      method: body.method,
      currency: body.currency,
      lines: [...merged].map(([variantId, quantity]) => ({ variantId, quantity })),
      couponCode: str(body.couponCode, 40) || null,
    },
  };
}

/* ───────────────────────── Quote ───────────────────────── */

export interface QuoteItem {
  productId: string;
  variantId: string;
  slug: string;
  sku: string;
  name: string;
  image: string | null;
  color: string;
  size: string;
  /** In order currency minor units */
  unitPrice: number;
  quantity: number;
}

export interface Quote {
  request: CheckoutRequest;
  items: QuoteItem[];
  totals: Totals;
  couponId: string | null;
}

/** Re-prices the bag from the database: live stock, coupon rules, house exchange rate. */
export async function quoteCheckout(request: CheckoutRequest): Promise<Result<Quote>> {
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: request.lines.map((l) => l.variantId) } },
    include: { product: true },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));

  const rows = [];
  for (const line of request.lines) {
    const v = byId.get(line.variantId);
    if (!v || !v.product.isActive) return bad("A piece in your bag is no longer available. Please remove it and try again.", 409);
    if (v.stock < line.quantity) {
      const label = `${v.product.name} (${v.color}${v.size !== "One Size" ? `, ${v.size}` : ""})`;
      return bad(
        v.stock === 0 ? `${label} has just sold out.` : `Only ${v.stock} left of ${label}. Please update your bag.`,
        409,
      );
    }
    rows.push({ v, quantity: line.quantity });
  }

  const usdSubtotal = rows.reduce((n, r) => n + r.v.product.price * r.quantity, 0);

  let coupon: { discountType: "PERCENTAGE" | "FIXED"; value: number } | null = null;
  let couponId: string | null = null;
  if (request.couponCode) {
    const check = await checkCoupon(request.couponCode, usdSubtotal);
    if (!check.ok) return bad(`Promo code: ${check.error}`, 422);
    coupon = { discountType: check.coupon.discountType, value: check.coupon.value };
    couponId = (await prisma.coupon.findUnique({ where: { code: check.coupon.code }, select: { id: true } }))?.id ?? null;
  }

  const { rates, freeShippingThreshold } = await getStoreSettings();
  const totals = computeTotals({
    freeShippingThreshold,
    lines: rows.map((r) => ({ price: r.v.product.price, quantity: r.quantity })),
    coupon,
    method: request.method,
    currency: request.currency,
    rate: rates[request.currency],
  });

  const items: QuoteItem[] = rows.map((r, i) => {
    const images = Array.isArray(r.v.product.images) ? (r.v.product.images as unknown[]) : [];
    return {
      productId: r.v.productId,
      variantId: r.v.id,
      slug: r.v.product.slug,
      sku: r.v.sku,
      name: r.v.product.name,
      image: typeof images[0] === "string" ? (images[0] as string) : null,
      color: r.v.color,
      size: r.v.size,
      unitPrice: totals.unitPrices[i],
      quantity: r.quantity,
    };
  });

  return { ok: true, data: { request, items, totals, couponId } };
}

/* ───────────────────────── Orders ───────────────────────── */

async function newOrderNumber(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const n = `HT-${randomInt(200000, 999999)}`;
    if (!(await prisma.order.findUnique({ where: { orderNumber: n }, select: { id: true } }))) return n;
  }
  return `HT-${Date.now().toString(36).toUpperCase()}`;
}

const ORDERS_COOKIE = "hittica_orders";

/** Remembers order numbers placed in this browser so guests can view their confirmation. */
async function rememberOrder(orderNumber: string) {
  const jar = await cookies();
  const list = (jar.get(ORDERS_COOKIE)?.value ?? "").split(".").filter(Boolean);
  const next = [orderNumber, ...list.filter((n) => n !== orderNumber)].slice(0, 10);
  jar.set(ORDERS_COOKIE, next.join("."), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** True when this browser placed the order (cookie) or it belongs to the signed-in user. */
export async function canViewOrder(order: { orderNumber: string; userId: string | null }, userId: string | null) {
  if (order.userId && userId && order.userId === userId) return true;
  const jar = await cookies();
  return (jar.get(ORDERS_COOKIE)?.value ?? "").split(".").includes(order.orderNumber);
}

/** Persists an UNPAID order from a quote. Stock is only taken once payment succeeds. */
export async function createPendingOrder(
  quote: Quote,
  opts: { userId: string | null; provider: "STRIPE" | "PAYPAL" | null; notes?: string },
) {
  const { request, items, totals } = quote;
  const orderNumber = await newOrderNumber();

  const order = await prisma.order.create({
    data: {
      orderNumber,
      userId: opts.userId,
      email: request.email,
      subtotal: totals.subtotal,
      discount: totals.discount,
      shipping: totals.shipping,
      tax: 0,
      total: totals.total,
      currency: totals.currency,
      exchangeRate: totals.rate,
      shippingMethod: request.method,
      couponId: quote.couponId,
      paymentProvider: opts.provider,
      shippingAddress: { ...request.address },
      notes: opts.notes ?? null,
      items: {
        create: items.map((it) => ({
          productId: it.productId,
          variantId: it.variantId,
          name: it.name,
          image: it.image,
          size: it.size,
          color: it.color,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
        })),
      },
    },
  });

  if (request.saveAddress && opts.userId) {
    const a = request.address;
    const dupe = await prisma.address.findFirst({
      where: { userId: opts.userId, line1: a.line1, postalCode: a.postalCode, country: a.country },
      select: { id: true },
    });
    if (!dupe) {
      const count = await prisma.address.count({ where: { userId: opts.userId } });
      await prisma.address.create({ data: { ...a, userId: opts.userId, isDefault: count === 0 } });
    }
  }

  await rememberOrder(orderNumber);
  return order;
}

export async function setPaymentRef(orderId: string, paymentRef: string) {
  await prisma.order.update({ where: { id: orderId }, data: { paymentRef } });
}

/**
 * Marks an order PAID exactly once (idempotent), then takes stock from each
 * variant and its product and counts the coupon use — all in one transaction.
 */
export async function finalizeOrder(orderId: string) {
  const slugs = new Set<string>();
  const finalized = await prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, paymentStatus: "UNPAID" },
      data: { paymentStatus: "PAID", status: "PAID" },
    });
    if (claimed.count === 0) return false;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: { include: { product: { select: { slug: true } } } } },
    });

    const shortfalls: string[] = [];
    for (const it of order.items) {
      if (it.product) slugs.add(it.product.slug);
      if (!it.variantId) continue;
      const v = await tx.productVariant.findUnique({ where: { id: it.variantId }, select: { stock: true } });
      if (!v) continue;
      const take = Math.min(v.stock, it.quantity);
      if (take < it.quantity) shortfalls.push(`${it.name} (${it.color}/${it.size}) short by ${it.quantity - take}`);
      if (take > 0) {
        await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { decrement: take } } });
        if (it.productId) await tx.product.update({ where: { id: it.productId }, data: { stock: { decrement: take } } });
      }
    }

    if (order.couponId) {
      await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { increment: 1 } } });
    }
    if (shortfalls.length) {
      await tx.order.update({
        where: { id: orderId },
        data: { notes: [order.notes, `Stock shortfall — review: ${shortfalls.join("; ")}`].filter(Boolean).join("\n") },
      });
    }
    return true;
  });

  if (finalized) {
    revalidateTag("products", { expire: 0 });
    for (const s of slugs) revalidateTag(`product:${s}`, { expire: 0 });
    // Exactly once per paid order (Stripe, PayPal, webhook or demo): confirmation + PDF invoice.
    scheduleEmail(() => sendOrderPlacedEmail(orderId));
  }
  return finalized;
}

/** Cancels an order whose payment never completed (no stock was taken). */
export async function abandonOrder(orderNumber: string) {
  await prisma.order.updateMany({
    where: { orderNumber, paymentStatus: "UNPAID" },
    data: { paymentStatus: "FAILED", status: "CANCELLED" },
  });
}

/**
 * For Stripe orders still UNPAID (e.g. after a 3-D Secure redirect), asks
 * Stripe for the PaymentIntent and finalizes when it has succeeded for the
 * exact amount and currency. Returns the PaymentIntent status, if any.
 */
export async function reconcileStripeOrder(order: {
  id: string;
  paymentProvider: string | null;
  paymentStatus: string;
  paymentRef: string | null;
  total: number;
  currency: string;
}): Promise<string | null> {
  if (order.paymentProvider !== "STRIPE" || order.paymentStatus !== "UNPAID" || !order.paymentRef) return null;
  const stripe = getStripe();
  if (!stripe) return null;
  const pi = await stripe.paymentIntents.retrieve(order.paymentRef);
  if (
    pi.status === "succeeded" &&
    pi.amount_received === order.total &&
    pi.currency === order.currency.toLowerCase() &&
    pi.metadata?.orderId === order.id
  ) {
    await finalizeOrder(order.id);
  }
  return pi.status;
}

/* ───────────────────────── Route helper ───────────────────────── */

/** Parse + re-price a checkout request body for the signed-in user (or guest). */
export async function prepareCheckout(
  body: Record<string, unknown> | null,
): Promise<Result<{ quote: Quote; userId: string | null }>> {
  if (!body) return bad("Invalid request");
  const parsed = parseCheckout(body);
  if (!parsed.ok) return parsed;
  const quote = await quoteCheckout(parsed.data);
  if (!quote.ok) return quote;
  const session = await getSession();
  return { ok: true, data: { quote: quote.data, userId: session?.user?.id ?? null } };
}
