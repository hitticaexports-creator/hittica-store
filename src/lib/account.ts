import "server-only";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Per-user data — intentionally uncached; always read inside <Suspense>. */

export async function getAccountOverview() {
  const user = await requireUser("/account");
  const [orders, orderCount, addressCount, openTickets] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { items: true },
    }),
    prisma.order.count({ where: { userId: user.id } }),
    prisma.address.count({ where: { userId: user.id } }),
    prisma.supportTicket.count({ where: { userId: user.id, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
  ]);
  return { user, orders, orderCount, addressCount, openTickets };
}

export async function getOrders() {
  const user = await requireUser("/account/orders");
  return prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { items: true },
  });
}

export async function getOrder(id: string) {
  const user = await requireUser(`/account/orders/${id}`);
  return prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { items: true, coupon: { select: { code: true } } },
  });
}

export async function getAddresses() {
  const user = await requireUser("/account/addresses");
  return prisma.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function getSupportData() {
  const user = await requireUser("/account/support");
  const [tickets, orders] = await Promise.all([
    prisma.supportTicket.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        order: { select: { orderNumber: true } },
        replies: { orderBy: { createdAt: "asc" }, select: { id: true, body: true, fromAdmin: true, createdAt: true } },
      },
    }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, orderNumber: true },
    }),
  ]);
  return { tickets, orders };
}
