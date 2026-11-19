import "server-only";
import { after } from "next/server";
import { sendEmail, siteUrl } from "@/lib/brevo";
import { orderDeliveredEmail, orderPlacedEmail, orderShippedEmail, type EmailAddress, type EmailOrder } from "@/lib/email-templates";
import { invoiceFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { prisma } from "@/lib/prisma";

const PAYMENT_LABEL: Record<string, string> = {
  STRIPE: "Card · Stripe",
  PAYPAL: "PayPal",
};

async function loadOrder(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: { include: { product: { select: { slug: true, sku: true } }, variant: { select: { sku: true } } } },
      coupon: { select: { code: true } },
      user: { select: { name: true } },
    },
  });
}

type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

function toEmailOrder(o: LoadedOrder): EmailOrder {
  const address = (o.shippingAddress ?? {}) as EmailAddress;
  return {
    orderNumber: o.orderNumber,
    customerName: o.user?.name ?? address.name ?? null,
    email: o.email,
    createdAt: o.createdAt,
    currency: o.currency,
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    tax: o.tax,
    total: o.total,
    couponCode: o.coupon?.code ?? null,
    shippingMethod: o.shippingMethod,
    paymentLabel: o.paymentProvider ? PAYMENT_LABEL[o.paymentProvider] ?? o.paymentProvider : "Demo checkout (no charge)",
    trackingNumber: o.trackingNumber,
    address,
    items: o.items.map((it) => ({
      name: it.name,
      color: it.color,
      size: it.size,
      sku: it.variant?.sku ?? it.product?.sku ?? null,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      slug: it.product?.slug ?? null,
    })),
    orderUrl: o.userId ? siteUrl(`/account/orders/${o.id}`) : siteUrl(`/order-confirmation/${o.orderNumber}`),
  };
}

/** Invoice PDF for an order (also used by the admin invoice download). */
export async function buildInvoicePdf(o: LoadedOrder) {
  const e = toEmailOrder(o);
  return renderInvoicePdf({
    orderNumber: e.orderNumber,
    createdAt: e.createdAt,
    customerName: e.customerName,
    email: e.email,
    address: e.address,
    currency: e.currency,
    subtotal: e.subtotal,
    discount: e.discount,
    couponCode: e.couponCode,
    shipping: e.shipping,
    shippingMethod: e.shippingMethod,
    tax: e.tax,
    total: e.total,
    paymentStatus: o.paymentStatus,
    paymentLabel: e.paymentLabel,
    items: e.items,
  });
}

export async function invoicePdfForOrder(orderId: string) {
  const o = await loadOrder(orderId);
  return o ? { pdf: await buildInvoicePdf(o), orderNumber: o.orderNumber } : null;
}

/** Order placement & billing confirmation, with the PDF invoice attached. */
export async function sendOrderPlacedEmail(orderId: string) {
  const o = await loadOrder(orderId);
  if (!o) return;
  const e = toEmailOrder(o);
  const pdf = await buildInvoicePdf(o);
  const mail = orderPlacedEmail(e);
  return sendEmail({
    to: { email: o.email, name: e.customerName },
    ...mail,
    attachments: [{ name: invoiceFileName(o.orderNumber), content: Buffer.from(pdf).toString("base64") }],
    tags: ["order-confirmation"],
  });
}

/** Dispatched / delivered notifications (triggered by admin status changes). */
export async function sendOrderStatusEmail(orderId: string, status: "SHIPPED" | "DELIVERED") {
  const o = await loadOrder(orderId);
  if (!o) return;
  const e = toEmailOrder(o);
  const mail =
    status === "SHIPPED"
      ? orderShippedEmail(e)
      : orderDeliveredEmail({
          ...e,
          // The PDP review form prompts sign-in when needed (verified-buyer badge for account orders).
          reviewUrl: (slug) => siteUrl(`/product/${slug}#reviews`),
        });
  return sendEmail({ to: { email: o.email, name: e.customerName }, ...mail, tags: [`order-${status.toLowerCase()}`] });
}

/**
 * Run an email job after the response is sent (Next `after`), so checkout and
 * admin saves never wait on — or fail because of — the mail provider.
 */
export function scheduleEmail(job: () => Promise<unknown>) {
  const run = () => job().catch((err) => console.error("[email] job failed", err));
  try {
    after(run);
  } catch {
    // Outside a request scope (scripts): just fire it.
    void run();
  }
}
