import { getSession } from "@/lib/auth";
import { canViewOrder, finalizeOrder } from "@/lib/checkout.server";
import { fail, json, readBody, str } from "@/lib/http";
import { capturePayPalOrder, paypalConfigured } from "@/lib/payments/paypal";
import { prisma } from "@/lib/prisma";

/** Captures an approved PayPal order, checks the captured amount, then finalizes the Hittica order. */
export async function POST(req: Request) {
  if (!paypalConfigured()) return fail("PayPal is not configured.", 503);

  const body = await readBody(req);
  const paypalOrderId = str(body?.paypalOrderId, 64);
  if (!paypalOrderId) return fail("Invalid request");

  const order = await prisma.order.findUnique({ where: { paymentRef: paypalOrderId } });
  const session = await getSession();
  if (!order || !(await canViewOrder(order, session?.user?.id ?? null))) return fail("Order not found", 404);
  if (order.paymentStatus === "PAID") return json({ orderNumber: order.orderNumber });

  try {
    const capture = await capturePayPalOrder(paypalOrderId);
    if (capture.status !== "COMPLETED" || capture.amount !== order.total || capture.currency !== order.currency) {
      return fail("PayPal did not complete the payment. Please try again.", 402);
    }
    await finalizeOrder(order.id);
    return json({ orderNumber: order.orderNumber });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "PayPal capture failed.", 502);
  }
}
