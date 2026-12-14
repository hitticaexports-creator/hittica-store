import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, newRef, notFound, positiveInt, requireAccess, requireStaff, scoped, text, type Actor } from "@/lib/portal/core";

type Tx = Prisma.TransactionClient;

/* ───────────── stock: onHand / reserved / inbound; available = onHand − reserved ───────────── */

export const available = (i: { onHand: number; reserved: number }) => i.onHand - i.reserved;

/** Manual correction by staff. Each adjustment is its own ledger row. */
export async function adjustStock(staff: Actor, ventureId: string, input: { sku: string; name?: string; delta: unknown }) {
  requireStaff(staff);
  const sku = text(input.sku, 2, 40, "a SKU").toUpperCase();
  const delta = typeof input.delta === "string" ? Number(input.delta) : (input.delta as number);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000) throw new PortalError("Enter a non-zero whole number.");
  return prisma.$transaction(async (tx) => {
    const existing = await tx.stockItem.findUnique({ where: { ventureId_sku: { ventureId, sku } } });
    if (!existing && delta < 0) throw new PortalError("Unknown SKU.");
    if (existing && existing.onHand + delta < existing.reserved) throw new PortalError("That would drop on-hand stock below what is reserved.", 422);
    const item = existing
      ? await tx.stockItem.update({ where: { id: existing.id }, data: { onHand: { increment: delta } } })
      : await tx.stockItem.create({ data: { ventureId, sku, name: text(input.name ?? sku, 2, 100, "an item name"), onHand: delta } });
    const mv = await tx.stockMovement.create({ data: { ventureId, stockItemId: item.id, type: "ADJUST", quantity: delta, refType: "ADJUST", refId: newRef("ADJ"), actorId: staff.id } });
    await audit(tx, { actor: staff, ventureId, action: "stock.adjusted", entityType: "StockItem", entityId: item.id, meta: { delta } });
    return mv;
  });
}

/* ───────────── customer orders (the venture's own customers) ───────────── */

export async function createCustomerOrder(actor: Actor, ventureId: string, input: { customer: string; channel?: string; currency?: string; lines: { sku: string; quantity: unknown; unitCents: unknown }[]; isDemo?: boolean }) {
  await requireAccess(actor, ventureId);
  const customer = text(input.customer, 2, 120, "the customer name");
  if (!input.lines.length || input.lines.length > 30) throw new PortalError("Add between 1 and 30 lines.");
  return prisma.$transaction(async (tx) => {
    const lines = [];
    for (const l of input.lines) {
      const sku = text(l.sku, 2, 40, "a SKU").toUpperCase();
      const item = await tx.stockItem.findUnique({ where: { ventureId_sku: { ventureId, sku } } }); // SKU must be this venture's
      if (!item) throw new PortalError(`Unknown SKU ${sku}.`, 422);
      lines.push({ sku, name: item.name, quantity: positiveInt(l.quantity), unitCents: positiveInt(l.unitCents, 100_000_000, "price in cents") });
    }
    const v = await tx.venture.findUniqueOrThrow({ where: { id: ventureId } });
    const total = lines.reduce((s, l) => s + l.quantity * l.unitCents, 0);
    const o = await tx.customerOrder.create({
      data: { ventureId, reference: newRef("CO"), customer, channel: (input.channel || "WEBSITE").slice(0, 30), currency: input.currency || v.currency, totalCents: total, isDemo: !!input.isDemo, lines: { create: lines } },
    });
    await audit(tx, { actor, ventureId, action: "order.created", entityType: "CustomerOrder", entityId: o.id });
    return o;
  });
}

/** PLACED → APPROVED: reserves stock for every line, all-or-nothing. */
export async function approveOrder(actor: Actor, orderId: string) {
  const o = await scoped(actor, () => prisma.customerOrder.findUnique({ where: { id: orderId }, include: { lines: true } }));
  return prisma.$transaction(async (tx) => {
    const r = await tx.customerOrder.updateMany({ where: { id: orderId, status: "PLACED" }, data: { status: "APPROVED" } });
    if (r.count !== 1) throw new PortalError("This order is not waiting for approval.", 409);
    for (const l of o.lines) {
      const item = await tx.stockItem.findUnique({ where: { ventureId_sku: { ventureId: o.ventureId, sku: l.sku } } });
      const ok = item && (await tx.stockItem.updateMany({ where: { id: item.id, onHand: { gte: item.reserved + l.quantity } }, data: { reserved: { increment: l.quantity } } })).count === 1;
      if (!item || !ok) throw new PortalError(`Not enough available stock for ${l.sku}.`, 422);
      await tx.stockMovement.create({ data: { ventureId: o.ventureId, stockItemId: item.id, type: "RESERVE", quantity: l.quantity, refType: "ORDER", refId: orderId, actorId: actor.id } });
    }
    await audit(tx, { actor, ventureId: o.ventureId, action: "order.approved", entityType: "CustomerOrder", entityId: orderId });
  });
}

/**
 * Partial or full shipment with tracking (staff). Every line id must belong to THIS order (indirect ids are
 * checked), quantity ≤ unshipped, then reserved + onHand drop together.
 */
export async function createShipment(staff: Actor, orderId: string, input: { carrier: string; tracking: string; lines: { orderLineId: string; quantity: unknown }[] }) {
  requireStaff(staff);
  const carrier = text(input.carrier, 2, 40, "a carrier");
  const tracking = text(input.tracking, 4, 60, "a tracking number");
  if (!input.lines.length) throw new PortalError("Choose at least one line to ship.");
  return prisma.$transaction(async (tx) => {
    const o = await tx.customerOrder.findUnique({ where: { id: orderId }, include: { lines: true } });
    if (!o) throw notFound();
    if (!["APPROVED", "PARTIALLY_SHIPPED"].includes(o.status)) throw new PortalError("Only approved orders can be shipped.", 409);
    const seen = new Set<string>();
    const picks = input.lines.map((p) => {
      const line = o.lines.find((l) => l.id === p.orderLineId);
      if (!line || seen.has(line.id)) throw new PortalError("A line does not belong to this order.", 422);
      seen.add(line.id);
      const qty = positiveInt(p.quantity);
      if (qty > line.quantity - line.shippedQty) throw new PortalError(`Only ${line.quantity - line.shippedQty} of ${line.sku} left to ship.`, 422);
      return { line, qty };
    });
    const shipment = await tx.shipment.create({ data: { ventureId: o.ventureId, orderId, carrier, tracking, lines: { create: picks.map((p) => ({ orderLineId: p.line.id, quantity: p.qty })) } } });
    for (const { line, qty } of picks) {
      const bumped = await tx.customerOrderLine.updateMany({ where: { id: line.id, shippedQty: line.shippedQty }, data: { shippedQty: { increment: qty } } });
      if (bumped.count !== 1) throw new PortalError("The order changed. Reload and try again.", 409);
      const item = await tx.stockItem.findUniqueOrThrow({ where: { ventureId_sku: { ventureId: o.ventureId, sku: line.sku } } });
      const moved = await tx.stockItem.updateMany({ where: { id: item.id, reserved: { gte: qty }, onHand: { gte: qty } }, data: { reserved: { decrement: qty }, onHand: { decrement: qty } } });
      if (moved.count !== 1) throw new PortalError(`Stock for ${line.sku} is not reserved for this shipment.`, 422);
      await tx.stockMovement.create({ data: { ventureId: o.ventureId, stockItemId: item.id, type: "SHIP", quantity: -qty, refType: "SHIPMENT", refId: shipment.id, actorId: staff.id } });
    }
    const fresh = await tx.customerOrderLine.findMany({ where: { orderId } });
    const done = fresh.every((l) => l.shippedQty >= l.quantity);
    await tx.customerOrder.update({ where: { id: orderId }, data: { status: done ? "SHIPPED" : "PARTIALLY_SHIPPED" } });
    await audit(tx, { actor: staff, ventureId: o.ventureId, action: "shipment.created", entityType: "Shipment", entityId: shipment.id, meta: { orderId, tracking, partial: !done } });
    return shipment;
  });
}

/* ───────────── returns: tracked separately from the order; restock happens at most once ───────────── */

export async function createReturn(actor: Actor, orderId: string, input: { reason?: string | null; lines: { orderLineId: string; quantity: unknown }[] }) {
  const base = await scoped(actor, () => prisma.customerOrder.findUnique({ where: { id: orderId }, select: { id: true, ventureId: true } }));
  if (!input.lines.length) throw new PortalError("Choose at least one line to return.");
  return prisma.$transaction(async (tx) => {
    const o = await tx.customerOrder.findUniqueOrThrow({ where: { id: base.id }, include: { lines: true } });
    const seen = new Set<string>();
    const picks = input.lines.map((p) => {
      const line = o.lines.find((l) => l.id === p.orderLineId); // indirect id must belong to this order
      if (!line || seen.has(line.id)) throw new PortalError("A line does not belong to this order.", 422);
      seen.add(line.id);
      const qty = positiveInt(p.quantity);
      if (qty > line.shippedQty - line.returnedQty) throw new PortalError(`Only ${line.shippedQty - line.returnedQty} of ${line.sku} can be returned.`, 422);
      return { line, qty };
    });
    for (const { line, qty } of picks) await tx.customerOrderLine.update({ where: { id: line.id }, data: { returnedQty: { increment: qty } } });
    const r = await tx.returnRecord.create({
      data: { ventureId: o.ventureId, orderId, reference: newRef("RT"), reason: input.reason?.trim().slice(0, 500) || null, lines: { create: picks.map((p) => ({ orderLineId: p.line.id, quantity: p.qty })) } },
    });
    await audit(tx, { actor, ventureId: o.ventureId, action: "return.requested", entityType: "ReturnRecord", entityId: r.id });
    return r;
  });
}

const moveReturn = async (staff: Actor, id: string, from: string[], to: string, extra: Prisma.ReturnRecordUpdateManyMutationInput, fn?: (tx: Tx, r: { ventureId: string; lines: { orderLineId: string; quantity: number }[] }) => Promise<void>) => {
  requireStaff(staff);
  const r = await prisma.returnRecord.findUnique({ where: { id }, include: { lines: true } });
  if (!r) throw notFound();
  await prisma.$transaction(async (tx) => {
    const c = await tx.returnRecord.updateMany({ where: { id, status: { in: from } }, data: { status: to, ...extra } });
    if (c.count !== 1) throw new PortalError(`This return is not in a state that allows "${to.toLowerCase()}".`, 409);
    await fn?.(tx, r);
    await audit(tx, { actor: staff, ventureId: r.ventureId, action: `return.${to.toLowerCase()}`, entityType: "ReturnRecord", entityId: id, meta: { from: r.status } });
  });
};

export const receiveReturn = (staff: Actor, id: string, refundCents?: unknown) =>
  moveReturn(staff, id, ["REQUESTED"], "RECEIVED", { refundCents: refundCents ? positiveInt(refundCents, 100_000_000, "refund in cents") : 0 });

/** RECEIVED → RESTOCKED. The status compare-and-set makes a second call fail; the ledger key makes a duplicate post impossible. */
export const restockReturn = (staff: Actor, id: string) =>
  moveReturn(staff, id, ["RECEIVED"], "RESTOCKED", {}, async (tx, r) => {
    for (const l of r.lines) {
      const line = await tx.customerOrderLine.findUniqueOrThrow({ where: { id: l.orderLineId } });
      const item = await tx.stockItem.findUniqueOrThrow({ where: { ventureId_sku: { ventureId: r.ventureId, sku: line.sku } } });
      await tx.stockItem.update({ where: { id: item.id }, data: { onHand: { increment: l.quantity } } });
      await tx.stockMovement.create({ data: { ventureId: r.ventureId, stockItemId: item.id, type: "RETURN_RESTOCK", quantity: l.quantity, refType: "RETURN", refId: id, actorId: staff.id } });
    }
  });

export const rejectReturn = (staff: Actor, id: string) =>
  moveReturn(staff, id, ["REQUESTED", "RECEIVED"], "REJECTED", {}, async (tx, r) => {
    for (const l of r.lines) await tx.customerOrderLine.update({ where: { id: l.orderLineId }, data: { returnedQty: { decrement: l.quantity } } });
  });
