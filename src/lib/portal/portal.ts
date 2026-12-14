import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, newRef, notFound, positiveInt, requireAccess, requireMember, requireStaff, scoped, text, type Actor } from "@/lib/portal/core";

/* ───────────── milestones (staff manage, everyone in the venture reads) ───────────── */

export const MILESTONE_STATUSES = ["PENDING", "IN_PROGRESS", "DONE", "BLOCKED"] as const;

export async function addMilestone(staff: Actor, ventureId: string, title: string, detail: string | null, dueAt: string | null) {
  requireStaff(staff);
  const t = text(title, 3, 120, "a milestone title");
  const due = dueAt ? new Date(dueAt) : null;
  if (due && Number.isNaN(due.getTime())) throw new PortalError("Enter a valid due date.");
  return prisma.$transaction(async (tx) => {
    const max = await tx.milestone.aggregate({ where: { ventureId }, _max: { sortOrder: true } });
    const m = await tx.milestone.create({ data: { ventureId, title: t, detail: detail?.trim() || null, dueAt: due, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await audit(tx, { actor: staff, ventureId, action: "milestone.added", entityType: "Milestone", entityId: m.id });
    return m;
  });
}

export async function setMilestoneStatus(staff: Actor, id: string, status: string) {
  requireStaff(staff);
  if (!(MILESTONE_STATUSES as readonly string[]).includes(status)) throw new PortalError("Unknown status.");
  const m = await prisma.milestone.findUnique({ where: { id } });
  if (!m) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.milestone.update({ where: { id }, data: { status, completedAt: status === "DONE" ? new Date() : null } });
    await audit(tx, { actor: staff, ventureId: m.ventureId, action: "milestone.status", entityType: "Milestone", entityId: id, meta: { from: m.status, to: status } });
  });
}

/* ───────────── approvals ───────────── */

export const APPROVAL_KINDS = ["BRANDING", "SAMPLE", "STORE"] as const;

export async function requestApproval(staff: Actor, ventureId: string, input: { kind: string; title: string; detail?: string | null; documentId?: string | null }) {
  requireStaff(staff);
  if (!(APPROVAL_KINDS as readonly string[]).includes(input.kind)) throw new PortalError("Choose branding, sample or store.");
  const title = text(input.title, 3, 140, "a title");
  if (input.documentId) {
    // Indirect id: the attached document must belong to this same venture.
    const d = await prisma.ventureDocument.findUnique({ where: { id: input.documentId }, select: { ventureId: true } });
    if (!d || d.ventureId !== ventureId) throw new PortalError("That document does not belong to this venture.", 422);
  }
  return prisma.$transaction(async (tx) => {
    const a = await tx.approval.create({ data: { ventureId, kind: input.kind, title, detail: input.detail?.trim() || null, documentId: input.documentId || null } });
    await audit(tx, { actor: staff, ventureId, action: "approval.requested", entityType: "Approval", entityId: a.id, meta: { kind: input.kind } });
    return a;
  });
}

/** Only a member founder decides, once: PENDING → APPROVED | CHANGES_REQUESTED (compare-and-set). */
export async function decideApproval(actor: Actor, id: string, decision: "APPROVED" | "CHANGES_REQUESTED", comment: string | null) {
  const a = await prisma.approval.findUnique({ where: { id } });
  if (!a) throw notFound();
  await requireMember(actor, a.ventureId);
  const note = comment?.trim() || null;
  if (decision === "CHANGES_REQUESTED" && (!note || note.length < 5)) throw new PortalError("Tell us what should change (at least 5 characters).");
  await prisma.$transaction(async (tx) => {
    const r = await tx.approval.updateMany({ where: { id, status: "PENDING" }, data: { status: decision, comment: note, decidedById: actor.id, decidedAt: new Date() } });
    if (r.count !== 1) throw new PortalError("This item has already been decided.", 409);
    await audit(tx, { actor, ventureId: a.ventureId, action: `approval.${decision.toLowerCase()}`, entityType: "Approval", entityId: id, meta: { kind: a.kind } });
  });
}

/* ───────────── documents (files live outside public/, served only through an authorised route) ───────────── */

export const DOC_KINDS = ["CONTRACT", "PROPOSAL", "ARTWORK", "INVOICE", "OTHER"] as const;
const MAX_DOC = 8 * 1024 * 1024;
const privateDir = () => path.join(process.env.PRIVATE_DIR || path.join(process.cwd(), ".private"), "documents");

const sniff = (b: Buffer) =>
  b.subarray(0, 4).toString("latin1") === "%PDF" ? "application/pdf"
  : b[0] === 0x89 && b.subarray(1, 4).toString("latin1") === "PNG" ? "image/png"
  : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg"
  : null;

export async function addDocument(actor: Actor, ventureId: string, input: { title: string; kind: string; fileName: string; data: Buffer }) {
  await requireAccess(actor, ventureId, prisma, "onboarding");
  const kind = (DOC_KINDS as readonly string[]).includes(input.kind) ? input.kind : "OTHER";
  if (input.data.length === 0 || input.data.length > MAX_DOC) throw new PortalError("Files must be between 1 byte and 8 MB.");
  const mime = sniff(input.data);
  if (!mime) throw new PortalError("Upload a PDF, PNG or JPEG file.");
  const title = text(input.title, 2, 140, "a document title"); // validate before anything touches disk
  const storageKey = randomBytes(16).toString("hex");
  const file = path.join(privateDir(), storageKey);
  await mkdir(privateDir(), { recursive: true });
  await writeFile(file, input.data, { flag: "wx" });
  try {
    return await prisma.$transaction(async (tx) => {
      const d = await tx.ventureDocument.create({
        data: { ventureId, title, kind, fileName: input.fileName.replace(/[^\w.\- ]/g, "_").slice(0, 120) || "document", mime, size: input.data.length, storageKey, uploadedById: actor.id },
      });
      await audit(tx, { actor, ventureId, action: "document.added", entityType: "VentureDocument", entityId: d.id, meta: { kind } });
      return d;
    });
  } catch (e) {
    await unlink(file).catch(() => {}); // the DB save failed: never leave an orphaned private file behind
    throw e;
  }
}

/** Authorised read by id. Not-yours and missing are both 404. */
export async function readDocument(actor: Actor, id: string) {
  const d = await scoped(actor, () => prisma.ventureDocument.findUnique({ where: { id } }), prisma, "onboarding");
  const data = await readFile(path.join(privateDir(), d.storageKey)).catch(() => null);
  if (!data) throw notFound();
  return { doc: d, data };
}

/* ───────────── messages ───────────── */

export async function postMessage(actor: Actor, ventureId: string, body: string) {
  await requireAccess(actor, ventureId, prisma, "onboarding");
  const b = text(body, 2, 4000, "a message");
  return prisma.$transaction(async (tx) => {
    const m = await tx.ventureMessage.create({ data: { ventureId, authorId: actor.id, fromStaff: actor.role !== "FOUNDER", body: b } });
    await audit(tx, { actor, ventureId, action: "message.posted", entityType: "VentureMessage", entityId: m.id });
    return m;
  });
}

/* ───────────── supply orders: request → quote → founder approval → production → received ───────────── */

export const SUPPLY_KINDS = ["SAMPLE", "CUSTOM", "PACKAGING", "REORDER"] as const;

export async function requestSupplyOrder(actor: Actor, ventureId: string, input: { kind: string; brief: string; lines: { sku: string; name: string; quantity: unknown }[] }) {
  await requireMember(actor, ventureId);
  if (!(SUPPLY_KINDS as readonly string[]).includes(input.kind)) throw new PortalError("Choose sample, custom, packaging or reorder.");
  const brief = text(input.brief, 10, 2000, "a brief");
  if (!input.lines.length || input.lines.length > 20) throw new PortalError("Add between 1 and 20 lines.");
  const lines = input.lines.map((l) => ({ sku: text(l.sku, 2, 40, "a SKU").toUpperCase(), name: text(l.name, 2, 100, "an item name"), quantity: positiveInt(l.quantity) }));
  return prisma.$transaction(async (tx) => {
    const o = await tx.supplyOrder.create({ data: { ventureId, reference: newRef("SO"), kind: input.kind, brief, lines: { create: lines } } });
    await audit(tx, { actor, ventureId, action: "supply.requested", entityType: "SupplyOrder", entityId: o.id, meta: { kind: input.kind } });
    return o;
  });
}

/** Moves a supply order one step with compare-and-set on its current status. */
async function step(actor: Actor, id: string, from: string[], to: string, extra: Record<string, unknown>, action: string, after?: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], o: { ventureId: string; lines: { sku: string; name: string; quantity: number }[] }) => Promise<void>) {
  const o = await prisma.supplyOrder.findUnique({ where: { id }, include: { lines: true } });
  if (!o) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.supplyOrder.updateMany({ where: { id, status: { in: from } }, data: { status: to, ...extra } });
    if (r.count !== 1) throw new PortalError(`This order can no longer move to ${to.toLowerCase().replace("_", " ")}.`, 409);
    await audit(tx, { actor, ventureId: o.ventureId, action, entityType: "SupplyOrder", entityId: id, meta: { from: o.status, to } });
    await after?.(tx, o);
  });
}

export async function quoteSupplyOrder(staff: Actor, id: string, quoteCents: unknown, note: string | null) {
  requireStaff(staff);
  const cents = positiveInt(quoteCents, 100_000_000, "amount in cents");
  await step(staff, id, ["REQUESTED", "QUOTED"], "QUOTED", { quoteCents: cents, quoteNote: note?.trim() || null, quotedAt: new Date() }, "supply.quoted");
}

/** The founder approves (or declines) the quote. Staff cannot approve on their behalf. */
export async function decideSupplyQuote(actor: Actor, id: string, approve: boolean) {
  const o = await prisma.supplyOrder.findUnique({ where: { id }, select: { ventureId: true } });
  if (!o) throw notFound();
  await requireMember(actor, o.ventureId);
  await step(actor, id, ["QUOTED"], approve ? "APPROVED" : "DECLINED", approve ? { approvedById: actor.id, approvedAt: new Date() } : {}, approve ? "supply.approved" : "supply.declined");
}

/** Production starts: the lines become inbound stock. */
export async function startProduction(staff: Actor, id: string) {
  requireStaff(staff);
  await step(staff, id, ["APPROVED"], "IN_PRODUCTION", {}, "supply.in_production", async (tx, o) => {
    for (const l of o.lines) {
      const item = await tx.stockItem.upsert({ where: { ventureId_sku: { ventureId: o.ventureId, sku: l.sku } }, update: { inbound: { increment: l.quantity } }, create: { ventureId: o.ventureId, sku: l.sku, name: l.name, inbound: l.quantity } });
      await tx.stockMovement.create({ data: { ventureId: o.ventureId, stockItemId: item.id, type: "INBOUND", quantity: l.quantity, refType: "SUPPLY", refId: id, actorId: staff.id } });
    }
  });
}
export const markReady = (staff: Actor, id: string) => (requireStaff(staff), step(staff, id, ["IN_PRODUCTION"], "READY", {}, "supply.ready"));

/** Goods arrive: inbound → on hand, once (the movement key is unique per supply order + item). */
export async function receiveSupply(staff: Actor, id: string) {
  requireStaff(staff);
  await step(staff, id, ["READY"], "RECEIVED", {}, "supply.received", async (tx, o) => {
    for (const l of o.lines) {
      const item = await tx.stockItem.findUniqueOrThrow({ where: { ventureId_sku: { ventureId: o.ventureId, sku: l.sku } } });
      await tx.stockItem.update({ where: { id: item.id }, data: { inbound: { decrement: Math.min(l.quantity, item.inbound) }, onHand: { increment: l.quantity } } });
      await tx.stockMovement.create({ data: { ventureId: o.ventureId, stockItemId: item.id, type: "RECEIPT", quantity: l.quantity, refType: "SUPPLY", refId: id, actorId: staff.id } });
    }
  });
}

/* ───────────── overview ───────────── */

export async function overview(actor: Actor, ventureId: string) {
  await requireAccess(actor, ventureId);
  const [venture, milestones, approvals, quotes, openOrders, returns, messages] = await Promise.all([
    prisma.venture.findUnique({ where: { id: ventureId } }),
    prisma.milestone.findMany({ where: { ventureId }, orderBy: { sortOrder: "asc" } }),
    prisma.approval.count({ where: { ventureId, status: "PENDING" } }),
    prisma.supplyOrder.count({ where: { ventureId, status: "QUOTED" } }),
    prisma.customerOrder.count({ where: { ventureId, status: { in: ["PLACED", "APPROVED", "PARTIALLY_SHIPPED"] } } }),
    prisma.returnRecord.count({ where: { ventureId, status: { in: ["REQUESTED", "RECEIVED"] } } }),
    prisma.ventureMessage.findFirst({ where: { ventureId, fromStaff: true }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  if (!venture) throw notFound();
  return { venture, milestones, actions: { approvals, quotes, openOrders, returns }, lastStaffMessage: messages?.createdAt ?? null };
}
