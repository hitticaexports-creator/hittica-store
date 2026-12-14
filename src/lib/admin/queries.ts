import "server-only";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cleanSwatches } from "@/lib/swatch";
import { CATEGORIES } from "@/lib/categories";
import { LOW_STOCK, ORDER_STATUSES, TICKET_STATUSES, type OrderStatusKey, type TicketStatusKey } from "@/lib/admin/constants";
import { normalizeSettings, SETTING_KEYS } from "@/lib/settings";
import type { Prisma } from "@/generated/prisma/client";

/*
 * Admin read models. Every loader re-checks the ADMIN role (the proxy is only
 * an optimistic gate) and is uncached — call them inside <Suspense>.
 */

const DAY = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Revenue counts paid orders that were not cancelled or refunded. */
const REVENUE_WHERE: Prisma.OrderWhereInput = {
  paymentStatus: "PAID",
  status: { notIn: ["CANCELLED", "REFUNDED"] },
};

const toUsd = (minor: number, rate: number) => (rate > 0 ? minor / rate : minor);

export interface DashboardData {
  revenueUsd: number;
  revenueOrders: number;
  placedOrders: number;
  awaitingPayment: number;
  aovUsd: number;
  last30Usd: number;
  prev30Usd: number;
  byCurrency: { currency: string; native: number; usd: number; orders: number }[];
  /** Daily USD-cent revenue for the last 90 days (oldest first). */
  trend: { date: string; usd: number; orders: number }[];
  byCategory: { key: string; label: string; usd: number; units: number }[];
  tickets: { active: number; open: number; urgent: number };
  lowStock: { count: number; soldOut: number; items: { id: string; productId: string; product: string; color: string; size: string; stock: number }[] };
  toFulfil: number;
  recent: { id: string; orderNumber: string; email: string; total: number; currency: string; status: string; createdAt: string }[];
}

export async function getDashboardData(): Promise<DashboardData> {
  await requireAdmin();
  const since = new Date(Date.now() - 90 * DAY);

  const [revenueOrders, placedOrders, awaitingPayment, tickets, urgent, lowVariants, lowCount, soldOut, toFulfil, recent] =
    await Promise.all([
      prisma.order.findMany({
        where: REVENUE_WHERE,
        select: {
          total: true,
          currency: true,
          exchangeRate: true,
          createdAt: true,
          items: { select: { unitPrice: true, quantity: true, product: { select: { category: true } } } },
        },
      }),
      prisma.order.count({ where: { paymentStatus: { in: ["PAID", "REFUNDED"] } } }),
      prisma.order.count({ where: { paymentStatus: "UNPAID", status: "PENDING" } }),
      prisma.supportTicket.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.supportTicket.count({ where: { priority: "URGENT", status: { in: ["OPEN", "IN_PROGRESS"] } } }),
      prisma.productVariant.findMany({
        where: { stock: { lte: LOW_STOCK }, product: { isActive: true } },
        orderBy: [{ stock: "asc" }, { sku: "asc" }],
        take: 8,
        select: { id: true, productId: true, color: true, size: true, stock: true, product: { select: { name: true } } },
      }),
      prisma.productVariant.count({ where: { stock: { lte: LOW_STOCK }, product: { isActive: true } } }),
      prisma.productVariant.count({ where: { stock: 0, product: { isActive: true } } }),
      prisma.order.count({ where: { paymentStatus: "PAID", status: { in: ["PAID", "PROCESSING"] } } }),
      prisma.order.findMany({
        where: { paymentStatus: { not: "UNPAID" } },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, orderNumber: true, email: true, total: true, currency: true, status: true, createdAt: true },
      }),
    ]);

  let revenueUsd = 0;
  let last30Usd = 0;
  let prev30Usd = 0;
  const now = Date.now();
  const currencies = new Map<string, { native: number; usd: number; orders: number }>();
  const days = new Map<string, { usd: number; orders: number }>();
  for (let i = 89; i >= 0; i--) days.set(dayKey(new Date(now - i * DAY)), { usd: 0, orders: 0 });
  const categories = new Map<string, { usd: number; units: number }>();

  for (const o of revenueOrders) {
    const usd = toUsd(o.total, o.exchangeRate);
    revenueUsd += usd;
    const age = now - o.createdAt.getTime();
    if (age <= 30 * DAY) last30Usd += usd;
    else if (age <= 60 * DAY) prev30Usd += usd;

    const c = currencies.get(o.currency) ?? { native: 0, usd: 0, orders: 0 };
    c.native += o.total;
    c.usd += usd;
    c.orders += 1;
    currencies.set(o.currency, c);

    if (o.createdAt >= since) {
      const d = days.get(dayKey(o.createdAt));
      if (d) {
        d.usd += usd;
        d.orders += 1;
      }
    }

    for (const it of o.items) {
      const key = it.product?.category ?? "ARCHIVED";
      const cat = categories.get(key) ?? { usd: 0, units: 0 };
      cat.usd += toUsd(it.unitPrice * it.quantity, o.exchangeRate);
      cat.units += it.quantity;
      categories.set(key, cat);
    }
  }

  const ticketCount = (s: string) => tickets.find((t) => t.status === s)?._count._all ?? 0;

  return {
    revenueUsd: Math.round(revenueUsd),
    revenueOrders: revenueOrders.length,
    placedOrders,
    awaitingPayment,
    aovUsd: revenueOrders.length ? Math.round(revenueUsd / revenueOrders.length) : 0,
    last30Usd: Math.round(last30Usd),
    prev30Usd: Math.round(prev30Usd),
    byCurrency: [...currencies.entries()]
      .map(([currency, v]) => ({ currency, native: v.native, usd: Math.round(v.usd), orders: v.orders }))
      .sort((a, b) => b.usd - a.usd),
    trend: [...days.entries()].map(([date, v]) => ({ date, usd: Math.round(v.usd), orders: v.orders })),
    byCategory: [
      ...CATEGORIES.map((c) => ({ key: c.key as string, label: c.label as string })),
      ...(categories.has("ARCHIVED") ? [{ key: "ARCHIVED", label: "Archived" }] : []),
    ]
      .map((c) => ({ ...c, usd: Math.round(categories.get(c.key)?.usd ?? 0), units: categories.get(c.key)?.units ?? 0 }))
      .sort((a, b) => b.usd - a.usd),
    tickets: {
      active: ticketCount("OPEN") + ticketCount("IN_PROGRESS"),
      open: ticketCount("OPEN"),
      urgent,
    },
    lowStock: {
      count: lowCount,
      soldOut,
      items: lowVariants.map((v) => ({
        id: v.id,
        productId: v.productId,
        product: v.product.name,
        color: v.color,
        size: v.size,
        stock: v.stock,
      })),
    },
    toFulfil,
    recent: recent.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
  };
}

/* ───────────────────────── Products ───────────────────────── */

const asStrings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  image: string;
  featured: boolean;
  heroFeatured: boolean;
  isActive: boolean;
  variantCount: number;
  lowVariants: number;
  soldOutVariants: number;
  sales: number;
  updatedAt: string;
}

export async function getAdminProducts(): Promise<AdminProductRow[]> {
  await requireAdmin();
  const rows = await prisma.product.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { variants: { select: { stock: true } }, _count: { select: { orderItems: true } } },
  });
  return rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    category: p.category,
    price: p.price,
    stock: p.stock,
    image: asStrings(p.images)[0] ?? "",
    featured: p.featured,
    heroFeatured: p.heroFeatured,
    isActive: p.isActive,
    variantCount: p.variants.length,
    lowVariants: p.variants.filter((v) => v.stock > 0 && v.stock <= LOW_STOCK).length,
    soldOutVariants: p.variants.filter((v) => v.stock === 0).length,
    sales: p._count.orderItems,
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export interface AdminProductForm {
  id: string | null;
  slug: string;
  name: string;
  sku: string;
  description: string;
  category: string;
  price: number;
  compareAt: number | null;
  material: string;
  images: string[];
  /** Catalog Cover for grids (null → first image) */
  coverImage: string | null;
  /** Approved swatch hex per color */
  colorSwatches: Record<string, string>;
  /** Default color (card photo + first color shown) */
  defaultColor: string | null;
  featured: boolean;
  heroFeatured: boolean;
  isActive: boolean;
  variants: { id: string | null; color: string; size: string; sku: string; stock: number }[];
  orderCount: number;
}

export async function getAdminProduct(id: string): Promise<AdminProductForm | null> {
  await requireAdmin();
  const p = await prisma.product.findUnique({
    where: { id },
    include: { variants: { orderBy: [{ color: "asc" }, { size: "asc" }] }, _count: { select: { orderItems: true } } },
  });
  if (!p) return null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    description: p.description,
    category: p.category,
    price: p.price,
    compareAt: p.compareAt,
    material: p.material ?? "",
    images: asStrings(p.images),
    coverImage: p.coverImage,
    colorSwatches: cleanSwatches(p.colorSwatches, [...new Set(p.variants.map((v) => v.color))]),
    defaultColor: p.color,
    featured: p.featured,
    heroFeatured: p.heroFeatured,
    isActive: p.isActive,
    variants: p.variants.map((v) => ({ id: v.id, color: v.color, size: v.size, sku: v.sku, stock: v.stock })),
    orderCount: p._count.orderItems,
  };
}

/* ───────────────────────── Orders ───────────────────────── */

const PAGE_SIZE = 25;

export async function getAdminOrders(params: { status?: string; q?: string; page?: number }) {
  await requireAdmin();
  const status = ORDER_STATUSES.includes(params.status as OrderStatusKey) ? (params.status as OrderStatusKey) : null;
  const q = params.q?.trim().slice(0, 80) ?? "";
  const page = Math.max(1, Math.floor(params.page ?? 1));

  const where: Prisma.OrderWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { orderNumber: { contains: q.toUpperCase() } },
            { email: { contains: q.toLowerCase() } },
            { trackingNumber: { contains: q } },
          ],
        }
      : {}),
  };

  const [orders, total, counts] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        email: true,
        status: true,
        paymentStatus: true,
        paymentProvider: true,
        total: true,
        currency: true,
        createdAt: true,
        shippingAddress: true,
        trackingNumber: true,
        _count: { select: { items: true } },
      },
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  return {
    orders,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    status,
    q,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<OrderStatusKey, number>>,
  };
}

export async function getAdminOrder(id: string) {
  await requireAdmin();
  return prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { product: { select: { id: true, slug: true, sku: true } }, variant: { select: { sku: true } } } },
      coupon: { select: { code: true } },
      user: { select: { id: true, name: true, email: true, phone: true, createdAt: true, _count: { select: { orders: true } } } },
      supportTickets: { select: { id: true, subject: true, status: true } },
    },
  });
}

/* ───────────────────────── Support ───────────────────────── */

export async function getAdminTickets(params: { status?: string }) {
  await requireAdmin();
  const status = TICKET_STATUSES.includes(params.status as TicketStatusKey) ? (params.status as TicketStatusKey) : null;
  const [tickets, counts] = await Promise.all([
    prisma.supportTicket.findMany({
      where: status ? { status } : {},
      orderBy: [{ updatedAt: "desc" }],
      include: {
        order: { select: { id: true, orderNumber: true } },
        user: { select: { name: true } },
        replies: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
      },
    }),
    prisma.supportTicket.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return {
    status,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<TicketStatusKey, number>>,
    tickets: tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      message: t.message,
      status: t.status,
      priority: t.priority,
      email: t.email,
      name: t.name ?? t.user?.name ?? null,
      order: t.order,
      legacyReply: t.adminReply,
      resolvedAt: t.resolvedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      replies: t.replies.map((r) => ({
        id: r.id,
        body: r.body,
        fromAdmin: r.fromAdmin,
        author: r.author?.name ?? (r.fromAdmin ? "Atelier" : "Client"),
        createdAt: r.createdAt.toISOString(),
      })),
    })),
  };
}

export type AdminTicket = Awaited<ReturnType<typeof getAdminTickets>>["tickets"][number];

/* ───────────────────────── Coupons & settings ───────────────────────── */

export async function getAdminCoupons() {
  await requireAdmin();
  const rows = await prisma.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
  return rows.map((c) => ({
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    value: c.value,
    minOrderAmount: c.minOrderAmount,
    maxUses: c.maxUses,
    usedCount: c.usedCount,
    startsAt: c.startsAt?.toISOString() ?? null,
    expiresAt: c.expiresAt?.toISOString() ?? null,
    isActive: c.isActive,
  }));
}

export type AdminCoupon = Awaited<ReturnType<typeof getAdminCoupons>>[number];

/** Fresh (uncached) settings for the admin form. */
export async function getAdminSettings() {
  await requireAdmin();
  const rows = await prisma.storeSetting.findMany({
    where: { key: { in: Object.values(SETTING_KEYS) } },
    select: { key: true, value: true, updatedAt: true },
  });
  const updated = rows.reduce<Date | null>((d, r) => (!d || r.updatedAt > d ? r.updatedAt : d), null);
  return { settings: normalizeSettings(rows), updatedAt: updated?.toISOString() ?? null };
}

/** Counts for sidebar badges. */
export async function getAdminBadges() {
  await requireAdmin();
  const [toFulfil, openTickets, newEnquiries] = await Promise.all([
    prisma.order.count({ where: { paymentStatus: "PAID", status: { in: ["PAID", "PROCESSING"] } } }),
    prisma.supportTicket.count({ where: { status: "OPEN" } }),
    prisma.b2BEnquiry.count({ where: { status: "NEW" } }),
  ]);
  return { orders: toFulfil, support: openTickets, enquiries: newEnquiries };
}

/* ───────────────────────── B2B catalogue ───────────────────────── */

export async function getAdminB2BProducts(status?: string) {
  await requireAdmin();
  const where = status === "DRAFT" || status === "PUBLISHED" ? { status } : {};
  const [rows, grouped] = await Promise.all([
    prisma.b2BProduct.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: { id: true, reference: true, title: true, category: true, subcategory: true, image: true, status: true, publishedAt: true, createdAt: true },
    }),
    prisma.b2BProduct.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts = { DRAFT: 0, PUBLISHED: 0 };
  for (const g of grouped) if (g.status === "DRAFT" || g.status === "PUBLISHED") counts[g.status] = g._count._all;
  return {
    rows: rows.map((r) => ({ ...r, publishedAt: r.publishedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString() })),
    counts,
    status: status === "DRAFT" || status === "PUBLISHED" ? status : null,
  };
}

export async function getAdminB2BProduct(id: string) {
  await requireAdmin();
  return prisma.b2BProduct.findUnique({ where: { id } });
}

export async function getAdminB2BEnquiries(status?: string) {
  await requireAdmin();
  const where = status ? { status } : {};
  const [rows, grouped] = await Promise.all([
    prisma.b2BEnquiry.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, omit: { ipHash: true } }),
    prisma.b2BEnquiry.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts: Record<string, number> = {};
  for (const g of grouped) counts[g.status] = g._count._all;
  return {
    rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() })),
    counts,
    status: status ?? null,
  };
}

/* ───────────────────────── Hittica Partners ───────────────────────── */

const iso = <T extends { createdAt: Date; updatedAt: Date }>(r: T) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });

export async function getAdminPartners() {
  await requireAdmin();
  const [founders, rfqs] = await Promise.all([
    prisma.founderApplication.findMany({ orderBy: { createdAt: "desc" }, take: 200, omit: { ipHash: true, idempotencyKey: true } }),
    prisma.partnerRfq.findMany({ orderBy: { createdAt: "desc" }, take: 200, omit: { ipHash: true, idempotencyKey: true }, include: { items: true } }),
  ]);
  return { founders: founders.map(iso), rfqs: rfqs.map(iso) };
}
