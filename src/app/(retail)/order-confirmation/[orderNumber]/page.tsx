import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import OrderConfirmation, { type ConfirmationData } from "@/components/checkout/OrderConfirmation";
import { getCurrentUser } from "@/lib/auth";
import { canViewOrder, reconcileStripeOrder } from "@/lib/checkout.server";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Order confirmed",
  robots: { index: false, follow: false },
};

type Address = { name?: string; line1?: string; line2?: string | null; city?: string; state?: string | null; postalCode?: string; country?: string };

const load = (orderNumber: string) =>
  prisma.order.findUnique({ where: { orderNumber }, include: { items: true, coupon: { select: { code: true } } } });

async function Confirmation({ params }: { params: PageProps<"/order-confirmation/[orderNumber]">["params"] }) {
  const { orderNumber } = await params;
  let order = await load(decodeURIComponent(orderNumber));
  const user = await getCurrentUser();
  if (!order || !(await canViewOrder(order, user?.id ?? null))) notFound();

  // Returning from a 3-D Secure / redirect payment: confirm with Stripe before showing the result.
  if (order.paymentStatus === "UNPAID" && order.paymentProvider === "STRIPE") {
    try {
      await reconcileStripeOrder(order);
      order = (await load(order.orderNumber))!;
    } catch {
      /* show the pending state */
    }
  }

  const addr = (order.shippingAddress ?? {}) as Address;
  const data: ConfirmationData = {
    id: order.id,
    orderNumber: order.orderNumber,
    email: order.email,
    status: order.paymentStatus === "PAID" ? "paid" : order.paymentStatus === "FAILED" ? "failed" : "pending",
    provider: order.paymentProvider ?? (order.paymentRef?.startsWith("demo_") ? "DEMO" : null),
    currency: order.currency,
    exchangeRate: order.exchangeRate,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    total: order.total,
    couponCode: order.coupon?.code ?? null,
    shippingMethod: order.shippingMethod,
    createdAt: order.createdAt.toISOString(),
    address: {
      name: addr.name ?? "",
      line1: addr.line1 ?? "",
      line2: addr.line2 ?? null,
      city: addr.city ?? "",
      state: addr.state ?? null,
      postalCode: addr.postalCode ?? "",
      country: addr.country ?? "",
    },
    items: order.items.map((it) => ({
      id: it.id,
      name: it.name,
      image: it.image,
      color: it.color,
      size: it.size,
      quantity: it.quantity,
      lineTotal: it.unitPrice * it.quantity,
    })),
    isOwner: Boolean(user && order.userId === user.id),
  };

  return <OrderConfirmation order={data} />;
}

export default function OrderConfirmationPage(props: PageProps<"/order-confirmation/[orderNumber]">) {
  return (
    <main id="main" className="min-h-[80vh] bg-canvas">
      <Suspense fallback={<div className="mx-auto mt-40 h-96 max-w-4xl animate-pulse bg-stone/40" />}>
        <Confirmation params={props.params} />
      </Suspense>
    </main>
  );
}
