import "server-only";
import { prisma } from "@/lib/prisma";
import { activateInTx } from "@/lib/portal/onboarding";
import { PortalError, audit, hasAccess, isFinance, type Db, type Scope, newRef, notFound, positiveInt, requireFinance, text, type Actor } from "@/lib/portal/core";

/*
 * Invoices, manual/test payment records and monthly settlements. Records only: nothing here talks to a
 * payment provider, charges a card or pays anyone out. All money is integer minor units in the invoice currency.
 */

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];
export const PAYMENT_METHODS = ["MANUAL", "TEST"] as const;
export const INVOICE_KINDS = ["ONBOARDING", "REIMBURSEMENT", "OTHER"] as const;
/** Payout initiation does not exist in this build. Settlements record agreed figures only. */
export const PAYOUTS_ENABLED = false;

export type InvoiceLine = { description: string; quantity: number; unitCents: number };
const MAX_CENTS = 100_000_000;

/** Finance staff see everything; a founder sees only their own venture's records. */
/** Finance staff see everything; a founder sees invoices during onboarding, but settlements only once the venture is active. */
async function requireView(a: Actor, ventureId: string, scope: Scope = "onboarding") {
  if (!(isFinance(a) || (await hasAccess(a, ventureId, prisma, scope)))) throw notFound();
}

const sum = (rows: { amountCents: number }[]) => rows.reduce((s, r) => s + r.amountCents, 0);
const stateFor = (total: number, paid: number, issued: boolean) => (paid >= total ? "PAID" : paid > 0 ? "PART_PAID" : issued ? "ISSUED" : "DRAFT");

/* ───── invoices ───── */

export async function createInvoice(actor: Actor, ventureId: string, input: { lines: InvoiceLine[]; currency?: string; dueAt?: string | null; isDemo?: boolean; kind?: string }) {
  requireFinance(actor);
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { id: true, currency: true, isDemo: true } });
  if (!v) throw notFound();
  if (!input.lines.length || input.lines.length > 30) throw new PortalError("Add between 1 and 30 lines.");
  const currency = (input.currency || v.currency).toUpperCase();
  if (!CURRENCIES.includes(currency)) throw new PortalError("Unsupported currency.");
  const lines = input.lines.map((l) => ({ description: text(l.description, 2, 160, "a line description"), quantity: positiveInt(l.quantity, 100_000), unitCents: positiveInt(l.unitCents, MAX_CENTS, "unit price") }));
  const total = lines.reduce((s, l) => s + l.quantity * l.unitCents, 0);
  if (total > MAX_CENTS) throw new PortalError("Invoice total is too large.");
  const kind = input.kind ?? "OTHER";
  if (!(INVOICE_KINDS as readonly string[]).includes(kind)) throw new PortalError("Unknown invoice type.");
  const due = input.dueAt ? new Date(input.dueAt) : null;
  if (due && Number.isNaN(due.getTime())) throw new PortalError("Enter a valid due date.");
  return prisma.$transaction(async (tx) => {
    if (kind === "ONBOARDING" && (await tx.invoice.count({ where: { ventureId, kind, status: { not: "VOID" } } }))) throw new PortalError("This venture already has an onboarding invoice; void it first to replace it.", 409);
    const inv = await tx.invoice.create({ data: { ventureId, number: newRef("INV"), kind, currency, lines, totalCents: total, dueAt: due, isDemo: v.isDemo || !!input.isDemo, createdById: actor.id } });
    await audit(tx, { actor, ventureId, action: "invoice.created", entityType: "Invoice", entityId: inv.id, meta: { total, currency, kind } });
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
  const ref = input.reference?.trim().slice(0, 120) || null;
  if (method === "MANUAL" && (!ref || ref.length < 4)) throw new PortalError("A manual payment needs the bank or processor reference you reconciled it against.");
  const received = input.receivedAt ? new Date(input.receivedAt) : new Date();
  if (Number.isNaN(received.getTime()) || received.getTime() > Date.now() + 86_400_000) throw new PortalError("Enter a valid received date.");

  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv) throw notFound();
    const prior = await tx.payment.findUnique({ where: { idempotencyKey: key } });
    if (prior) {
      if (prior.invoiceId !== invoiceId || prior.amountCents !== amount || prior.currency !== input.currency.toUpperCase()) throw new PortalError("That idempotency key was already used for a different payment.", 409);
      return { payment: prior, invoice: inv, replayed: true, activated: false };
    }
    if (method === "TEST" && !inv.isDemo) throw new PortalError("Test payments are only for demo invoices. Record real receipts as MANUAL with a reference.", 422);
    if (!["ISSUED", "PART_PAID"].includes(inv.status)) throw new PortalError("Payments can only be recorded against an issued, unpaid invoice.", 409);
    if (input.currency.toUpperCase() !== inv.currency) throw new PortalError(`Currency mismatch: this invoice is in ${inv.currency}.`, 422);
    const paid = sum(await tx.payment.findMany({ where: { invoiceId }, select: { amountCents: true } }));
    if (amount > inv.totalCents - paid) throw new PortalError("That amount is more than the balance due.", 422);
    const payment = await tx.payment.create({ data: { ventureId: inv.ventureId, invoiceId, amountCents: amount, currency: inv.currency, method, reference: ref, idempotencyKey: key, receiptNumber: newRef("RC"), isDemo: inv.isDemo || method === "TEST", receivedAt: received, recordedById: actor.id } });
    const now = paid + amount;
    const invoice = await tx.invoice.update({ where: { id: invoiceId }, data: { paidCents: now, status: stateFor(inv.totalCents, now, true) } });
    await audit(tx, { actor, ventureId: inv.ventureId, action: "payment.recorded", entityType: "Payment", entityId: payment.id, meta: { invoiceId, amount, method } });
    // Only staff-confirmed MANUAL receipts open the portal; TEST records never do.
    let activated = false;
    if (inv.kind === "ONBOARDING") {
      const manual = sum(await tx.payment.findMany({ where: { invoiceId, method: "MANUAL" }, select: { amountCents: true } }));
      if (manual >= inv.totalCents) activated = await activateInTx(tx, actor, inv.ventureId, "PAYMENT");
    }
    return { payment, invoice, replayed: false, activated };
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

/* ───── cash-close ledger + monthly settlements ─────
 *
 * Settlement inputs are ONLY confirmed ledger entries: cleared customer receipts, refunds actually paid, and confirmed
 * eligible costs. Orders, approvals and shipments never count as money. The $999 onboarding fee and inventory
 * reimbursements are invoices and are outside this ledger by construction.
 */

export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
export const ENTRY_KINDS = ["RECEIPT", "REFUND", "COST"] as const;
const thisPeriod = () => new Date().toISOString().slice(0, 7);

async function latestSignedOff(db: Db, ventureId: string, before?: string) {
  return db.settlement.findFirst({ where: { ventureId, status: "SIGNED_OFF", ...(before ? { period: { lt: before } } : {}) }, orderBy: { period: "desc" } });
}
/** A period is open for new/changed entries only after the latest signed-off period. */
async function requireOpenPeriod(db: Db, ventureId: string, period: string) {
  const last = await latestSignedOff(db, ventureId);
  if (last && period <= last.period) throw new PortalError(`${period} is closed (signed off through ${last.period}). Date an adjusting entry in an open month instead.`, 409);
}

/**
 * Pure rule (pending owner sign-off of the accounting model):
 *   pool = net receipts − net refunds − confirmed costs;  net = pool − losses brought forward.
 *   net ≤ 0 → nothing is distributed and the remaining loss is carried forward.
 *   reserve = floor(net × reserveBps / 10 000) (agreed rate); the rest is split equally;
 *   the odd cent (if the remainder is odd) goes into the reserve, never silently to either party.
 *   Invariant: founder + Hittica + reserve = net.
 */
export function splitSettlement(pool: number, lossBroughtForward: number, reserveBps: number) {
  const net = pool - lossBroughtForward;
  if (net <= 0) return { net, reserveCents: 0, distributableCents: 0, founderCents: 0, hitticaCents: 0, lossCarriedForwardCents: -net, roundingNote: net < 0 ? "Loss carried forward; nothing distributed." : "Break-even after losses brought forward; nothing distributed." };
  const reserve0 = Math.floor((net * reserveBps) / 10_000);
  const rest = net - reserve0;
  const each = Math.floor(rest / 2);
  const odd = rest - each * 2;
  return { net, reserveCents: reserve0 + odd, distributableCents: each * 2, founderCents: each, hitticaCents: each, lossCarriedForwardCents: 0, roundingNote: odd ? "One odd cent added to the reserve." : null };
}

export type EntryInput = { kind: string; occurredOn: string; amountCents: unknown; taxCents?: unknown; customerOrderId?: string | null; reference: string; label: string };

export async function recordLedgerEntry(actor: Actor, ventureId: string, input: EntryInput) {
  requireFinance(actor);
  const kind = String(input.kind).toUpperCase();
  if (!(ENTRY_KINDS as readonly string[]).includes(kind)) throw new PortalError("Entry type must be receipt, refund or cost.");
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { currency: true, isDemo: true } });
  if (!v) throw notFound();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(input.occurredOn) ? new Date(`${input.occurredOn}T00:00:00Z`) : null;
  if (!day || Number.isNaN(day.getTime()) || day.getTime() > Date.now() + 86_400_000) throw new PortalError("Enter the date the money cleared (YYYY-MM-DD, not in the future).");
  const amount = positiveInt(input.amountCents, MAX_CENTS, "amount");
  const tax = input.taxCents === undefined || input.taxCents === "" || input.taxCents === null ? 0 : Number(input.taxCents);
  if (!Number.isInteger(tax) || tax < 0 || tax > amount) throw new PortalError("Indirect tax must be between 0 and the amount.");
  if (kind === "COST" && tax !== 0) throw new PortalError("Enter costs as the full eligible amount; tax applies to receipts and refunds only.");
  const period = input.occurredOn.slice(0, 7);
  return prisma.$transaction(async (tx) => {
    await requireOpenPeriod(tx, ventureId, period);
    if (input.customerOrderId) {
      const o = await tx.customerOrder.findUnique({ where: { id: input.customerOrderId }, select: { ventureId: true, totalCents: true } });
      if (!o || o.ventureId !== ventureId) throw new PortalError("That order does not belong to this venture.", 422); // indirect id
      if (kind === "RECEIPT") {
        const prior = (await tx.ledgerEntry.aggregate({ where: { customerOrderId: input.customerOrderId, kind: "RECEIPT" }, _sum: { amountCents: true } }))._sum.amountCents ?? 0;
        if (prior + amount > o.totalCents) throw new PortalError("Receipts for this order would exceed its total.", 422);
      }
    }
    const e = await tx.ledgerEntry.create({ data: { ventureId, kind, occurredOn: day, period, currency: v.currency, amountCents: amount, taxCents: tax, customerOrderId: input.customerOrderId || null, reference: text(input.reference, 4, 120, "the bank/processor/supplier reference"), label: text(input.label, 2, 120, "a label"), isDemo: v.isDemo, enteredById: actor.id } });
    await audit(tx, { actor, ventureId, action: "ledger.recorded", entityType: "LedgerEntry", entityId: e.id, meta: { kind, amount, tax, period } });
    return e;
  });
}

/** Reconciliation step: someone confirms the entry matches the bank/processor/supplier record (for costs: that it is eligible). */
export async function confirmLedgerEntry(actor: Actor, entryId: string) {
  requireFinance(actor);
  const e = await prisma.ledgerEntry.findUnique({ where: { id: entryId } });
  if (!e) throw notFound();
  await prisma.$transaction(async (tx) => {
    await requireOpenPeriod(tx, e.ventureId, e.period);
    const r = await tx.ledgerEntry.updateMany({ where: { id: entryId, confirmedAt: null, settlementId: null }, data: { confirmedAt: new Date(), confirmedById: actor.id } });
    if (r.count !== 1) throw new PortalError("This entry is already confirmed.", 409);
    await audit(tx, { actor, ventureId: e.ventureId, action: "ledger.confirmed", entityType: "LedgerEntry", entityId: entryId });
  });
}

export async function deleteLedgerEntry(actor: Actor, entryId: string) {
  requireFinance(actor);
  const e = await prisma.ledgerEntry.findUnique({ where: { id: entryId } });
  if (!e) throw notFound();
  if (e.confirmedAt) throw new PortalError("Confirmed entries are permanent. Add an adjusting entry instead.", 409);
  await prisma.$transaction(async (tx) => {
    await tx.ledgerEntry.delete({ where: { id: entryId } });
    await audit(tx, { actor, ventureId: e.ventureId, action: "ledger.deleted", entityType: "LedgerEntry", entityId: entryId, meta: { kind: e.kind, amount: e.amountCents } });
  });
}

export async function loadLedger(actor: Actor, ventureId: string) {
  requireFinance(actor);
  return prisma.ledgerEntry.findMany({ where: { ventureId }, orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }], take: 200 });
}

/** The agreed reserve rate. Until an admin records it, settlements stay inactive for the venture. Immutable once any settlement exists. */
export async function confirmSettlementTerms(admin: Actor, ventureId: string, input: { reserveBps: number; note: string }) {
  if (admin.role !== "ADMIN") throw new PortalError("Only an admin can record agreed settlement terms.", 403);
  if (!Number.isInteger(input.reserveBps) || input.reserveBps < 0 || input.reserveBps > 5000) throw new PortalError("Reserve must be between 0% and 50%.");
  const note = text(input.note, 10, 300, "where the agreement is recorded (10+ characters)");
  return prisma.$transaction(async (tx) => {
    if (!(await tx.venture.findUnique({ where: { id: ventureId }, select: { id: true } }))) throw notFound();
    if (await tx.settlement.count({ where: { ventureId } })) throw new PortalError("Terms cannot change once a settlement exists.", 409);
    await tx.venture.update({ where: { id: ventureId }, data: { settlementReserveBps: input.reserveBps, termsConfirmedAt: new Date(), termsConfirmedById: admin.id, termsNote: note } });
    await audit(tx, { actor: admin, ventureId, action: "settlement.terms_confirmed", entityType: "Venture", entityId: ventureId, meta: { reserveBps: input.reserveBps } });
  });
}

type Computed = Awaited<ReturnType<typeof compute>>;
async function compute(db: Db, ventureId: string, period: string, reserveBps: number) {
  const entries = await db.ledgerEntry.findMany({ where: { ventureId, period, confirmedAt: { not: null }, OR: [{ settlementId: null }] } });
  const net = (k: string) => entries.filter((e) => e.kind === k).reduce((n, e) => n + e.amountCents - e.taxCents, 0);
  const receipts = net("RECEIPT"), refunds = net("REFUND");
  const costs = entries.filter((e) => e.kind === "COST");
  const costsCents = costs.reduce((n, e) => n + e.amountCents, 0);
  const prior = await latestSignedOff(db, ventureId, period);
  const lossBF = prior?.lossCarriedForwardCents ?? 0;
  const calc = splitSettlement(receipts - refunds - costsCents, lossBF, reserveBps);
  return { entries, receipts, refunds, costs, costsCents, lossBF, calc };
}

/** Prepares (or recalculates) a draft. Requires agreed terms and strict chronological close. */
export async function prepareSettlement(actor: Actor, ventureId: string, input: { period: string }) {
  requireFinance(actor);
  if (!PERIOD.test(input.period)) throw new PortalError("Period must look like 2026-11.");
  if (input.period > thisPeriod()) throw new PortalError("A future month cannot be settled.");
  return prisma.$transaction(async (tx) => {
    const v = await tx.venture.findUnique({ where: { id: ventureId } });
    if (!v) throw notFound();
    if (v.settlementReserveBps === null || !v.termsConfirmedAt) throw new PortalError("Settlements are not active for this venture: the agreed reserve and terms have not been recorded.", 409);
    await requireOpenPeriod(tx, ventureId, input.period);
    // Every earlier month that has any activity must already be signed off.
    const earlier = new Set([
      ...(await tx.ledgerEntry.findMany({ where: { ventureId, period: { lt: input.period } }, distinct: ["period"], select: { period: true } })).map((e) => e.period),
      ...(await tx.settlement.findMany({ where: { ventureId, period: { lt: input.period }, status: "DRAFT" }, select: { period: true } })).map((s) => s.period),
    ]);
    const signed = new Set((await tx.settlement.findMany({ where: { ventureId, status: "SIGNED_OFF" }, select: { period: true } })).map((s) => s.period));
    const open = [...earlier].filter((p) => !signed.has(p)).sort();
    if (open.length) throw new PortalError(`Settle earlier months first: ${open.join(", ")}.`, 409);
    const c = await compute(tx, ventureId, input.period, v.settlementReserveBps);
    const data = { currency: v.currency, grossCents: c.receipts, refundsCents: c.refunds, costs: c.costs.map((e) => ({ label: e.label, cents: e.amountCents, reference: e.reference, entryId: e.id })), costsCents: c.costsCents, reserveBps: v.settlementReserveBps, reserveCents: c.calc.reserveCents, distributableCents: c.calc.distributableCents, hitticaCents: c.calc.hitticaCents, founderCents: c.calc.founderCents, roundingNote: c.calc.roundingNote, lossBroughtForwardCents: c.lossBF, lossCarriedForwardCents: c.calc.lossCarriedForwardCents, entryCount: c.entries.length, isDemo: v.isDemo, preparedById: actor.id };
    const existing = await tx.settlement.findUnique({ where: { ventureId_period: { ventureId, period: input.period } } });
    const s = existing ? await tx.settlement.update({ where: { id: existing.id }, data }) : await tx.settlement.create({ data: { ventureId, period: input.period, ...data } });
    await audit(tx, { actor, ventureId, action: existing ? "settlement.recalculated" : "settlement.prepared", entityType: "Settlement", entityId: s.id, meta: { period: input.period, receipts: c.receipts, refunds: c.refunds, costs: c.costsCents, lossBF: c.lossBF, entries: c.entries.length } });
    return s;
  });
}

/**
 * DRAFT → SIGNED_OFF. Refuses if earlier months are open, any entry for the month is still unconfirmed, or the inputs
 * changed since the draft was calculated. Stamps the included entries so they are frozen with the settlement.
 * Records the agreed figures only; there is no payout step.
 */
export async function signOffSettlement(actor: Actor, settlementId: string) {
  requireFinance(actor);
  const s = await prisma.settlement.findUnique({ where: { id: settlementId } });
  if (!s) throw notFound();
  await prisma.$transaction(async (tx) => {
    const fresh = await tx.settlement.findUniqueOrThrow({ where: { id: settlementId } });
    if (fresh.status !== "DRAFT") throw new PortalError("This settlement is already signed off.", 409);
    const later = await tx.settlement.count({ where: { ventureId: s.ventureId, status: "SIGNED_OFF", period: { gte: s.period } } });
    if (later) throw new PortalError("A later month is already signed off.", 409);
    const signed = new Set((await tx.settlement.findMany({ where: { ventureId: s.ventureId, status: "SIGNED_OFF" }, select: { period: true } })).map((x) => x.period));
    const periods = new Set((await tx.ledgerEntry.findMany({ where: { ventureId: s.ventureId, period: { lt: s.period } }, distinct: ["period"], select: { period: true } })).map((e) => e.period));
    const open = [...periods].filter((p) => !signed.has(p));
    if (open.length) throw new PortalError(`Settle earlier months first: ${open.sort().join(", ")}.`, 409);
    const unconfirmed = await tx.ledgerEntry.count({ where: { ventureId: s.ventureId, period: s.period, confirmedAt: null } });
    if (unconfirmed) throw new PortalError(`${unconfirmed} entr${unconfirmed === 1 ? "y is" : "ies are"} not confirmed yet.`, 409);
    const c: Computed = await compute(tx, s.ventureId, s.period, fresh.reserveBps);
    if (c.receipts !== fresh.grossCents || c.refunds !== fresh.refundsCents || c.costsCents !== fresh.costsCents || c.lossBF !== fresh.lossBroughtForwardCents || c.entries.length !== fresh.entryCount) throw new PortalError("The inputs changed since this draft was calculated. Recalculate it first.", 409);
    const r = await tx.settlement.updateMany({ where: { id: settlementId, status: "DRAFT" }, data: { status: "SIGNED_OFF", signedOffById: actor.id, signedOffAt: new Date() } });
    if (r.count !== 1) throw new PortalError("This settlement is already signed off.", 409);
    const frozen = await tx.ledgerEntry.updateMany({ where: { id: { in: c.entries.map((e) => e.id) }, settlementId: null }, data: { settlementId } });
    if (frozen.count !== c.entries.length) throw new PortalError("Ledger changed while signing off. Try again.", 409);
    await audit(tx, { actor, ventureId: s.ventureId, action: "settlement.signed_off", entityType: "Settlement", entityId: settlementId, meta: { period: s.period, founder: fresh.founderCents, hittica: fresh.hitticaCents, reserve: fresh.reserveCents, lossCarriedForward: fresh.lossCarriedForwardCents } });
  });
}

export async function loadSettlements(actor: Actor, ventureId: string) {
  await requireView(actor, ventureId, "operational");
  // Founders only see figures that have been signed off.
  return prisma.settlement.findMany({ where: { ventureId, ...(isFinance(actor) ? {} : { status: "SIGNED_OFF" }) }, orderBy: { period: "desc" }, omit: { preparedById: true } });
}

/** Whether settlements are active for the venture (agreed terms recorded) — shown to staff and founders. */
export async function settlementTerms(actor: Actor, ventureId: string) {
  await requireView(actor, ventureId, "operational");
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { settlementReserveBps: true, termsConfirmedAt: true } });
  return { active: !!v && v.settlementReserveBps !== null && !!v.termsConfirmedAt, reserveBps: v?.settlementReserveBps ?? null };
}
