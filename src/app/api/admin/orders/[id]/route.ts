import { expireTags, withAdmin } from "@/lib/admin/api";
import { ORDER_STATUSES, type OrderStatusKey } from "@/lib/admin/constants";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { scheduleEmail, sendOrderStatusEmail } from "@/lib/order-emails.server";

const CLOSED: OrderStatusKey[] = ["CANCELLED", "REFUNDED"];

/**
 * Update an order: { status?, trackingNumber?, notes?, restock? }.
 * `restock: true` returns the items to variant + product stock when an order
 * moves into Cancelled/Refunded (only once, and only for paid orders whose
 * stock was taken at checkout).
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/orders/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) return fail("Order not found.", 404);

    const data: {
      status?: OrderStatusKey;
      paymentStatus?: "REFUNDED";
      trackingNumber?: string | null;
      notes?: string | null;
    } = {};

    if (body.status !== undefined) {
      if (!ORDER_STATUSES.includes(body.status as OrderStatusKey)) return fail("Unknown status.");
      data.status = body.status as OrderStatusKey;
      if (data.status === "REFUNDED" && order.paymentStatus === "PAID") data.paymentStatus = "REFUNDED";
    }
    if (body.trackingNumber !== undefined) {
      const t = str(body.trackingNumber, 60);
      if (t && !/^[A-Za-z0-9 -]{4,60}$/.test(t)) return fail("Tracking numbers use letters, numbers, spaces and dashes.");
      data.trackingNumber = t || null;
    }
    if (body.notes !== undefined) data.notes = str(body.notes, 2000) || null;

    const enteringClosed = !!data.status && CLOSED.includes(data.status) && !CLOSED.includes(order.status as OrderStatusKey);
    const restock = body.restock === true && enteringClosed && order.paymentStatus === "PAID";
    const units = order.items.reduce((n, it) => n + (it.variantId ? it.quantity : 0), 0);

    if (restock && units > 0) {
      const stamp = new Date().toISOString().slice(0, 10);
      const line = `[${stamp}] ${units} unit${units === 1 ? "" : "s"} returned to stock (${data.status!.toLowerCase()}).`;
      const base = data.notes !== undefined ? data.notes : order.notes;
      data.notes = base ? `${base}\n${line}` : line;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (restock) {
        for (const it of order.items) {
          if (!it.variantId) continue;
          const v = await tx.productVariant.findUnique({ where: { id: it.variantId }, select: { productId: true } });
          if (!v) continue;
          await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: it.quantity } } });
          await tx.product.update({ where: { id: v.productId }, data: { stock: { increment: it.quantity } } });
        }
      }
      return tx.order.update({
        where: { id },
        data,
        select: { status: true, paymentStatus: true, trackingNumber: true, notes: true, updatedAt: true },
      });
    });

    if (restock) {
      const slugs = await prisma.product.findMany({
        where: { id: { in: order.items.map((i) => i.productId).filter((x): x is string => !!x) } },
        select: { slug: true },
      });
      expireTags("products", ...slugs.map((s) => `product:${s.slug}`));
    }

    // Notify the client when an order newly becomes Shipped or Delivered.
    let emailed: "SHIPPED" | "DELIVERED" | null = null;
    if ((updated.status === "SHIPPED" || updated.status === "DELIVERED") && updated.status !== order.status) {
      emailed = updated.status;
      const s = updated.status;
      scheduleEmail(() => sendOrderStatusEmail(id, s));
    }

    return json({ ...updated, emailed, updatedAt: updated.updatedAt.toISOString(), restocked: restock ? units : 0 });
  });
}
