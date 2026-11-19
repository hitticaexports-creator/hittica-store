import { getSession } from "@/lib/auth";
import { canViewOrder, reconcileStripeOrder } from "@/lib/checkout.server";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** Called after Stripe confirms on the client: verifies the PaymentIntent server-side and finalizes. */
export async function POST(req: Request) {
  const body = await readBody(req);
  const orderNumber = str(body?.orderNumber, 32);
  if (!orderNumber) return fail("Invalid request");

  const order = await prisma.order.findUnique({ where: { orderNumber } });
  const session = await getSession();
  if (!order || !(await canViewOrder(order, session?.user?.id ?? null))) return fail("Order not found", 404);

  if (order.paymentStatus === "PAID") return json({ orderNumber, status: "paid" });

  const piStatus = await reconcileStripeOrder(order);
  const fresh = await prisma.order.findUnique({ where: { id: order.id }, select: { paymentStatus: true } });
  if (fresh?.paymentStatus === "PAID") return json({ orderNumber, status: "paid" });
  if (piStatus === "processing") return json({ orderNumber, status: "processing" });
  return fail("We couldn't confirm your payment yet.", 402);
}
