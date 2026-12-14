import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, hasAccess, isFinance, newRef, notFound, positiveInt, requireFinance, text, type Actor } from "@/lib/portal/core";

/*
 * Invoices, manual/test payment records and monthly settlements. Records only: nothing here talks to a
 * payment provider, charges a card or pays anyone out. All money is integer minor units in the invoice currency.
 */

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];
export const PAYMENT_METHODS = ["MANUAL", "TEST"] as const;
export const DEFAULT_RESERVE_BPS = 1000; // 10% of the profit pool is held back for returns / disputes

export type InvoiceLine = { description: string; quantity: number; unitCents: number };
const MAX_CENTS = 100_000_000;

/** Finance staff see everything; a founder sees only their own venture's records. */
async function canView(a: Actor, ventureId: string) {
  return isFinance(a) || hasAccess(a, ventureId);
}
async function requireView(a: Actor, ventureId: string) {
  if (!(await canView(a, ventureId))) throw notFound();
}

const sum = (rows: { amountCents: number }[]) => rows.reduce((s, r) => s + r.amountCents, 0);
const stateFor = (total: number, paid: number, issued: boolean) => (paid >= total ? "PAID" : paid > 0 ? "PART_PAID" : issued ? "ISSUED" : "DRAFT");

/* ───── invoices ───── */

export async function createInvoice(actor: Actor, ventureId: string, input: { lines: InvoiceLine[]; currency?: string; dueAt?: string | null; isDemo?: boolean }) {
  requireFinance(actor);
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { id: true, currency: true, isDemo: true } });
  if (!v) throw notFound();
  if (!input.lines.length || input.lines.length > 30) throw new PortalError("Add between 1 and 30 lines.");
  const currency = (input.currency || v.currency).toUpperCase();
  if (!CURRENCIES.includes(currency)) throw new PortalError("Unsupported currency.");
  const lines = input.lines.map((l) => ({ description: text(l.description, 2, 160, "a line description"), quantity: positiveInt(l.quantity, 100_000), unitCents: positiveInt(l.unitCents, MAX_CENTS, "unit price") }));
  const total = lines.reduce((s, l) => s + l.quantity * l.unitCents, 0);
  if (total > MAX_CENTS) throw new PortalError("Invoice total is too large.");
  const due = input.dueAt ? new Date(input.dueAt) : null;
  if (due && Number.isNaN(due.getTime())) throw new PortalError("Enter a valid due date.");
  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.create({ data: { ventureId, number: newRef("INV"), currency, lines, totalCents: total, dueAt: due, isDemo: v.isDemo || !!input.isDemo, createdById: actor.id } });
    await audit(tx, { actor, ventureId, action: "invoice.created", entityType: "Invoice", entityId: inv.id, meta: { total, currency } });
    return inv;
  });
}

export async function issueInvoice(actor: Actor, invoiceId: string) {
  requireFinance(actor);
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.invoice.updateMany({ where: { id: invoiceId, status: "DRAFT" }, data: { status: "ISSUED", issuedAt: new Date() } });
    if (r.count !== 1) throw new PortalError("Only a draft invoice can be issued.", 409);
    await audit(tx, { actor, ventureId: inv.ventureId, action: "invoice.issued", entityType: "Invoice", entityId: invoiceId });
  });
}

export async function voidInvoice(actor: Actor, invoiceId: string) {
  requireFinance(actor);
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.invoice.updateMany({ where: { id: invoiceId, status: { in: ["DRAFT", "ISSUED"] }, paidCents: 0 }, data: { status: "VOID" } });
    if (r.count !== 1) throw new PortalError("Only an unpaid draft or issued invoice can be voided.", 409);
    await audit(tx, { actor, ventureId: inv.ventureId, action: "invoice.voided", entityType: "Invoice", entityId: invoiceId });
  });
}

/**
 * Records a manual or test payment against an issued invoice. Idempotent on `idempotencyKey`: replaying the same
 * request returns the original receipt; reusing a key for a different amount/invoice is a conflict. Amount and
 * currency are checked against the invoice on the server, and the invoice state is recomputed from the ledger.
 */
export async function recordPayment(actor: Actor, invoiceId: string, input: { amountCents: unknown; currency: string; method: string; reference?: string | null; idempotencyKey: string; receivedAt?: string | null }) {
  requireFinance(actor);
  const key = text(input.idempotencyKey, 12, 80, "an idempotency key");
  const method = String(input.method).toUpperCase();
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) throw new PortalError("Payment method must be MANUAL or TEST.");
  const amount = positiveInt(input.amountCents, MAX_CENTS, "amount");
  const received = input.receivedAt ? new Date(input.receivedAt) : new Date();
  if (Number.isNaN(received.getTime()) || received.getTime() > Date.now() + 86_400_000) throw new PortalError("Enter a valid received date.");

  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv) throw notFound();
    const prior = await tx.payment.findUnique({ where: { idempotencyKey: key } });
    if (prior) {
      if (prior.invoiceId !== invoiceId || prior.amountCents !== amount || prior.currency !== input.currency.toUpperCase()) throw new PortalError("That idempotency key was already used for a different payment.", 409);
      return { payment: prior, invoice: inv, replayed: true };
    }
    if (!["ISSUED", "PART_PAID"].includes(inv.status)) throw new PortalError("Payments can only be recorded against an issued, unpaid invoice.", 409);
    if (input.currency.toUpperCase() !== inv.currency) throw new PortalError(`Currency mismatch: this invoice is in ${inv.currency}.`, 422);
    const paid = sum(await tx.payment.findMany({ where: { invoiceId }, select: { amountCents: true } }));
    if (amount > inv.totalCents - paid) throw new PortalError("That amount is more than the balance due.", 422);
    const payment = await tx.payment.create({ data: { ventureId: inv.ventureId, invoiceId, amountCents: amount, currency: inv.currency, method, reference: input.reference?.trim().slice(0, 120) || null, idempotencyKey: key, receiptNumber: newRef("RC"), isDemo: inv.isDemo || method === "TEST", receivedAt: received, recordedById: actor.id } });
    const now = paid + amount;
    const invoice = await tx.invoice.update({ where: { id: invoiceId }, data: { paidCents: now, status: stateFor(inv.totalCents, now, true) } });
    await audit(tx, { actor, ventureId: inv.ventureId, action: "payment.recorded", entityType: "Payment", entityId: payment.id, meta: { invoiceId, amount, method } });
    return { payment, invoice, replayed: false };
  });
}

/** Recomputes every invoice's paid amount and state from the payment ledger; fixes drift and returns what changed. */
export async function reconcileInvoices(actor: Actor, ventureId?: string) {
  requireFinance(actor);
  const invoices = await prisma.invoice.findMany({ where: { ...(ventureId ? { ventureId } : {}), status: { not: "VOID" } }, include: { payments: { select: { amountCents: true, currency: true } } } });
  const fixed: { number: string; was: { paid: number; status: string }; now: { paid: number; status: string } }[] = [];
  for (const inv of invoices) {
    const paid = sum(inv.payments);
    const status = inv.status === "DRAFT" ? "DRAFT" : stateFor(inv.totalCents, paid, true);
    if (paid !== inv.paidCents || status !== inv.status) {
      await prisma.$transaction(async (tx) => {
        await tx.invoice.update({ where: { id: inv.id }, data: { paidCents: paid, status } });
        await audit(tx, { actor, ventureId: inv.ventureId, action: "invoice.reconciled", entityType: "Invoice", entityId: inv.id, meta: { paid, status } });
      });
      fixed.push({ number: inv.number, was: { paid: inv.paidCents, status: inv.status }, now: { paid, status } });
    }
  }
  return { checked: invoices.length, fixed };
}

export async function loadInvoices(actor: Actor, ventureId: string) {
  await requireView(actor, ventureId);
  return prisma.invoice.findMany({ where: { ventureId, ...(isFinance(actor) ? {} : { status: { not: "DRAFT" } }) }, orderBy: { createdAt: "desc" }, include: { payments: { orderBy: { receivedAt: "asc" } } } });
}

/** Receipt for one payment. 404 unless the actor can see the payment's venture. */
export async function loadReceipt(actor: Actor, paymentId: string) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, include: { invoice: true } });
  if (!p) throw notFound();
  await requireView(actor, p.ventureId);
  const venture = await prisma.venture.findUniqueOrThrow({ where: { id: p.ventureId }, select: { name: true } });
  return { ...p, ventureName: venture.name };
}

/* ───── monthly settlements: 50:50 of the profit pool after refunds, costs and the reserve ───── */

export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
export type Cost = { label: string; cents: number };

/**
 * Cents rule (signed off): pool = gross − refunds − costs; reserve = floor(pool × bps / 10 000) when pool > 0;
 * distributable = pool − reserve (never negative; a loss month distributes nothing and is not carried forward here);
 * founder = floor(distributable / 2); Hittica = distributable − founder, so an odd cent goes to Hittica and the two
 * shares always add up exactly. Pure function so the tests can pin it.
 */
export function splitSettlement(grossCents: number, refundsCents: number, costsCents: number, reserveBps: number) {
  const pool = grossCents - refundsCents - costsCents;
  const reserveCents = pool > 0 ? Math.floor((pool * reserveBps) / 10_000) : 0;
  const distributableCents = Math.max(0, pool - reserveCents);
  const founderCents = Math.floor(distributableCents / 2);
  const hitticaCents = distributableCents - founderCents;
  const note = [pool <= 0 ? "No profit this period: nothing distributed." : null, distributableCents % 2 === 1 ? "Odd cent allocated to Hittica." : null].filter(Boolean).join(" ") || null;
  return { pool, reserveCents, distributableCents, founderCents, hitticaCents, roundingNote: note };
}

export async function prepareSettlement(actor: Actor, ventureId: string, input: { period: string; costs: Cost[]; reserveBps?: number }) {
  requireFinance(actor);
  if (!PERIOD.test(input.period)) throw new PortalError("Period must look like 2026-11.");
  const bps = input.reserveBps ?? DEFAULT_RESERVE_BPS;
  if (!Number.isInteger(bps) || bps < 0 || bps > 5000) throw new PortalError("Reserve must be between 0% and 50%.");
  const costs = input.costs.map((c) => ({ label: text(c.label, 2, 80, "a cost label"), cents: positiveInt(c.cents, MAX_CENTS, "cost") }));
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { currency: true, isDemo: true } });
  if (!v) throw notFound();
  const [y, m] = input.period.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 1));
  return prisma.$transaction(async (tx) => {
    const existing = await tx.settlement.findUnique({ where: { ventureId_period: { ventureId, period: input.period } } });
    if (existing?.status === "SIGNED_OFF") throw new PortalError("This period is already signed off.", 409);
    const orders = await tx.customerOrder.findMany({ where: { ventureId, status: { in: ["APPROVED", "PARTIALLY_SHIPPED", "SHIPPED"] }, orderedAt: { gte: from, lt: to } }, select: { totalCents: true, currency: true } });
    if (orders.some((o) => o.currency !== v.currency)) throw new PortalError(`Orders in more than one currency: settle in ${v.currency} only.`, 422);
    const gross = orders.reduce((s, o) => s + o.totalCents, 0);
    const returns = await tx.returnRecord.findMany({ where: { ventureId, status: { in: ["RECEIVED", "RESTOCKED"] }, createdAt: { gte: from, lt: to } }, select: { refundCents: true } });
    const refunds = returns.reduce((s, r) => s + r.refundCents, 0);
    const costsCents = costs.reduce((s, c) => s + c.cents, 0);
    const calc = splitSettlement(gross, refunds, costsCents, bps);
    const data = { currency: v.currency, grossCents: gross, refundsCents: refunds, costs, costsCents, reserveBps: bps, reserveCents: calc.reserveCents, distributableCents: calc.distributableCents, hitticaCents: calc.hitticaCents, founderCents: calc.founderCents, roundingNote: calc.roundingNote, isDemo: v.isDemo, preparedById: actor.id };
    const s = existing
      ? await tx.settlement.update({ where: { id: existing.id }, data })
      : await tx.settlement.create({ data: { ventureId, period: input.period, ...data } });
    await audit(tx, { actor, ventureId, action: existing ? "settlement.recalculated" : "settlement.prepared", entityType: "Settlement", entityId: s.id, meta: { period: input.period, gross, refunds, costsCents, distributable: calc.distributableCents } });
    return s;
  });
}

/** DRAFT → SIGNED_OFF. After this the row is frozen by a database trigger. This records an agreement; it pays nobody. */
export async function signOffSettlement(actor: Actor, settlementId: string) {
  requireFinance(actor);
  const s = await prisma.settlement.findUnique({ where: { id: settlementId } });
  if (!s) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.settlement.updateMany({ where: { id: settlementId, status: "DRAFT" }, data: { status: "SIGNED_OFF", signedOffById: actor.id, signedOffAt: new Date() } });
    if (r.count !== 1) throw new PortalError("This settlement is already signed off.", 409);
    await audit(tx, { actor, ventureId: s.ventureId, action: "settlement.signed_off", entityType: "Settlement", entityId: settlementId, meta: { period: s.period, founder: s.founderCents, hittica: s.hitticaCents } });
  });
}

export async function loadSettlements(actor: Actor, ventureId: string) {
  await requireView(actor, ventureId);
  // Founders only see figures that have been signed off.
  return prisma.settlement.findMany({ where: { ventureId, ...(isFinance(actor) ? {} : { status: "SIGNED_OFF" }) }, orderBy: { period: "desc" }, omit: { preparedById: true } });
}
