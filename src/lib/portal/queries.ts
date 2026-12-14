import "server-only";
import { prisma } from "@/lib/prisma";
import { requireAccess, type Actor, type Scope } from "@/lib/portal/core";

/** Read models for the portal and the admin workspace. Every loader checks venture access first. */
const guard = async (a: Actor, ventureId: string, scope: Scope = "operational") => requireAccess(a, ventureId, prisma, scope);

export async function loadApprovals(a: Actor, ventureId: string) {
  await guard(a, ventureId);
  return prisma.approval.findMany({ where: { ventureId }, orderBy: [{ status: "asc" }, { createdAt: "desc" }] });
}
export async function loadDocuments(a: Actor, ventureId: string) {
  await guard(a, ventureId, "onboarding");
  return prisma.ventureDocument.findMany({ where: { ventureId }, orderBy: { createdAt: "desc" }, omit: { storageKey: true } });
}
export async function loadMessages(a: Actor, ventureId: string) {
  await guard(a, ventureId, "onboarding");
  return prisma.ventureMessage.findMany({ where: { ventureId }, orderBy: { createdAt: "asc" }, take: 200 });
}
export async function loadSupply(a: Actor, ventureId: string) {
  await guard(a, ventureId);
  const orders = await prisma.supplyOrder.findMany({ where: { ventureId }, orderBy: { createdAt: "desc" }, include: { lines: true } });
  const history = await prisma.auditEvent.findMany({ where: { ventureId, entityType: "SupplyOrder", entityId: { in: orders.map((o) => o.id) } }, orderBy: { at: "asc" } });
  return orders.map((o) => ({ ...o, history: history.filter((h) => h.entityId === o.id) }));
}
export async function loadStock(a: Actor, ventureId: string) {
  await guard(a, ventureId);
  const [items, movements] = await Promise.all([
    prisma.stockItem.findMany({ where: { ventureId }, orderBy: { sku: "asc" } }),
    prisma.stockMovement.findMany({ where: { ventureId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return { items, movements };
}
export async function loadOrders(a: Actor, ventureId: string) {
  await guard(a, ventureId);
  const [orders, returns] = await Promise.all([
    prisma.customerOrder.findMany({ where: { ventureId }, orderBy: { orderedAt: "desc" }, include: { lines: true, shipments: { include: { lines: true } } } }),
    prisma.returnRecord.findMany({ where: { ventureId }, orderBy: { createdAt: "desc" }, include: { lines: true } }),
  ]);
  return { orders, returns };
}
export async function loadTimeline(a: Actor, ventureId: string, limit = 15) {
  await guard(a, ventureId);
  return prisma.auditEvent.findMany({ where: { ventureId }, orderBy: { at: "desc" }, take: limit });
}
