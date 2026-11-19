import { getSession } from "@/lib/auth";
import { abandonOrder, canViewOrder } from "@/lib/checkout.server";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** Cancels this browser's unpaid order after a declined/cancelled payment. */
export async function POST(req: Request) {
  const body = await readBody(req);
  const orderNumber = str(body?.orderNumber, 32);
  if (!orderNumber) return fail("Invalid request");

  const order = await prisma.order.findUnique({ where: { orderNumber }, select: { orderNumber: true, userId: true } });
  const session = await getSession();
  if (!order || !(await canViewOrder(order, session?.user?.id ?? null))) return fail("Order not found", 404);

  await abandonOrder(orderNumber);
  return json({ ok: true });
}
