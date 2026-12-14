import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireStaff, type Actor } from "@/lib/portal/core";

/*
 * Read models for the admin Founders command center (/admin/ventures). ADMIN only, read only: every figure comes from
 * records the portal already keeps (nothing here changes money, stock or approvals). "Actions" counts what is waiting on
 * HITTICA; "outstanding" also shows what waits on the founder, so staff can see the whole picture.
 */
export const PAGE_SIZE = 20;
export const STATES = ["onboarding", "active", "paused"] as const;
export type FounderState = (typeof STATES)[number];

export const stateOf = (v: { accessState: string; suspendedAt: Date | null }): FounderState => (v.suspendedAt ? "paused" : v.accessState === "ACTIVE" ? "active" : "onboarding");

export type Work = {
  approvalsPending: number; // waiting on the founder
  changesRequested: number; // waiting on Hittica (revise and resubmit)
  quotesToGive: number; // supply requests awaiting a quote
  supplyToStart: number; // founder-approved quotes awaiting production start
  ordersOpen: number;
  ordersToShip: number;
  returnsOpen: number;
  invoicesOpen: number;
  invoicesOverdue: number;
  unconfirmedLedger: number; // cash-close ledger entries not yet confirmed (confirmation is a single admin/finance action; two separate actors are not enforced)
  awaitingReply: boolean; // the latest message in the support thread is from the founder
};
const NONE: Work = { approvalsPending: 0, changesRequested: 0, quotesToGive: 0, supplyToStart: 0, ordersOpen: 0, ordersToShip: 0, returnsOpen: 0, invoicesOpen: 0, invoicesOverdue: 0, unconfirmedLedger: 0, awaitingReply: false };
/** Items waiting on Hittica (what "needs action" means). */
export const actionsOf = (w: Work) => w.changesRequested + w.quotesToGive + w.supplyToStart + w.ordersToShip + w.returnsOpen + w.unconfirmedLedger + (w.awaitingReply ? 1 : 0);

/** Open-work figures for every venture (or the given ids) in a handful of grouped queries. Tables are small; one row per venture/status. */
export async function loadWork(ventureIds?: string[]): Promise<Map<string, Work>> {
  const scope = ventureIds ? { ventureId: { in: ventureIds } } : {};
  const [approvals, supply, orders, returns, invoices, ledger, messages] = await Promise.all([
    prisma.approval.groupBy({ by: ["ventureId", "status"], where: { ...scope, status: { in: ["PENDING", "CHANGES_REQUESTED"] } }, _count: { _all: true } }),
    prisma.supplyOrder.groupBy({ by: ["ventureId", "status"], where: { ...scope, status: { in: ["REQUESTED", "APPROVED"] } }, _count: { _all: true } }),
    prisma.customerOrder.groupBy({ by: ["ventureId", "status"], where: { ...scope, status: { in: ["PLACED", "APPROVED", "PARTIALLY_SHIPPED"] } }, _count: { _all: true } }),
    prisma.returnRecord.groupBy({ by: ["ventureId"], where: { ...scope, status: { in: ["REQUESTED", "RECEIVED"] } }, _count: { _all: true } }),
    prisma.invoice.findMany({ where: { ...scope, status: { in: ["ISSUED", "PART_PAID"] } }, select: { ventureId: true, dueAt: true } }),
    prisma.ledgerEntry.groupBy({ by: ["ventureId"], where: { ...scope, confirmedAt: null }, _count: { _all: true } }),
    prisma.ventureMessage.findMany({ where: scope, orderBy: { createdAt: "desc" }, distinct: ["ventureId"], select: { ventureId: true, fromStaff: true } }),
  ]);
  const map = new Map<string, Work>();
  const w = (id: string) => map.get(id) ?? map.set(id, { ...NONE }).get(id)!;
  for (const r of approvals) { const x = w(r.ventureId); if (r.status === "PENDING") x.approvalsPending += r._count._all; else x.changesRequested += r._count._all; }
  for (const r of supply) { const x = w(r.ventureId); if (r.status === "REQUESTED") x.quotesToGive += r._count._all; else x.supplyToStart += r._count._all; }
  for (const r of orders) { w(r.ventureId).ordersOpen += r._count._all; if (r.status !== "PLACED") w(r.ventureId).ordersToShip += r._count._all; }
  for (const r of returns) w(r.ventureId).returnsOpen += r._count._all;
  const now = Date.now();
  for (const i of invoices) { const x = w(i.ventureId); x.invoicesOpen++; if (i.dueAt && i.dueAt.getTime() < now) x.invoicesOverdue++; }
  for (const r of ledger) w(r.ventureId).unconfirmedLedger += r._count._all;
  for (const m of messages) if (!m.fromStaff) w(m.ventureId).awaitingReply = true;
  return map;
}
export const workOf = (map: Map<string, Work>, id: string) => map.get(id) ?? NONE;

export type FounderQuery = { q?: string; state?: FounderState; manager?: string; demo?: "demo" | "real"; attention?: boolean; page?: number };

/** Parses untrusted search params into a safe query (unknown values are dropped, never thrown). */
export function parseFounderQuery(sp: Record<string, string | string[] | undefined>): FounderQuery {
  const one = (k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v)?.trim() || undefined; };
  const state = one("state");
  const demo = one("demo");
  const page = Number(one("page"));
  return {
    q: one("q")?.slice(0, 80),
    state: (STATES as readonly string[]).includes(state ?? "") ? (state as FounderState) : undefined,
    manager: one("manager")?.slice(0, 40),
    demo: demo === "demo" || demo === "real" ? demo : undefined,
    attention: one("attention") === "1" || undefined,
    page: Number.isInteger(page) && page > 1 && page < 10_000 ? page : 1,
  };
}

export async function founderSummary(staff: Actor) {
  requireStaff(staff);
  const [total, paused, active, demo, unassigned, work] = await Promise.all([
    prisma.venture.count(),
    prisma.venture.count({ where: { suspendedAt: { not: null } } }),
    prisma.venture.count({ where: { suspendedAt: null, accessState: "ACTIVE" } }),
    prisma.venture.count({ where: { isDemo: true } }),
    prisma.venture.count({ where: { managerId: null } }),
    loadWork(),
  ]);
  let needAction = 0, items = 0;
  for (const w of work.values()) { const n = actionsOf(w); if (n) needAction++; items += n; }
  return { total, onboarding: total - paused - active, active, paused, demo, unassigned, needAction, items };
}

export async function listFounders(staff: Actor, q: FounderQuery) {
  requireStaff(staff);
  const and: Prisma.VentureWhereInput[] = [];
  if (q.state === "paused") and.push({ suspendedAt: { not: null } });
  else if (q.state === "active") and.push({ suspendedAt: null, accessState: "ACTIVE" });
  else if (q.state === "onboarding") and.push({ suspendedAt: null, accessState: { not: "ACTIVE" } });
  if (q.manager === "none") and.push({ managerId: null });
  else if (q.manager) and.push({ managerId: q.manager });
  if (q.demo) and.push({ isDemo: q.demo === "demo" });
  if (q.q) {
    const term = q.q;
    const apps = await prisma.founderApplication.findMany({
      where: { OR: [{ brandName: { contains: term } }, { fullName: { contains: term } }, { email: { contains: term } }, { reference: { contains: term } }] },
      select: { id: true }, // no cap: an application-only match must never be silently dropped
    });
    and.push({ OR: [{ name: { contains: term } }, { applicationId: { in: apps.map((a) => a.id) } }, { members: { some: { user: { OR: [{ email: { contains: term } }, { name: { contains: term } }] } } } }] });
  }
  if (q.attention) {
    const work = await loadWork();
    and.push({ id: { in: [...work].filter(([, w]) => actionsOf(w) > 0).map(([id]) => id) } });
  }
  const where: Prisma.VentureWhereInput = and.length ? { AND: and } : {};
  const count = await prisma.venture.count({ where });
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(Math.max(q.page ?? 1, 1), pages); // an out-of-range page lands on the last one
  const rows = await prisma.venture.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { members: { include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" } } } });
  const ids = rows.map((v) => v.id);
  const [work, milestones, managers] = await Promise.all([
    loadWork(ids),
    prisma.milestone.groupBy({ by: ["ventureId", "status"], where: { ventureId: { in: ids } }, _count: { _all: true } }),
    prisma.user.findMany({ where: { id: { in: rows.map((v) => v.managerId).filter((x): x is string => !!x) } }, select: { id: true, name: true, email: true } }),
  ]);
  const mgr = new Map(managers.map((m) => [m.id, m.name ?? m.email]));
  const progress = (id: string) => {
    const mine = milestones.filter((m) => m.ventureId === id);
    const total = mine.reduce((n, m) => n + m._count._all, 0);
    return { done: mine.filter((m) => m.status === "DONE").reduce((n, m) => n + m._count._all, 0), total };
  };
  return {
    count, page, pages,
    rows: rows.map((v) => ({
      id: v.id, name: v.name, isDemo: v.isDemo, state: stateOf(v), createdAt: v.createdAt, suspendedReason: v.suspendedReason,
      manager: v.managerId ? mgr.get(v.managerId) ?? null : null, founder: v.members[0] ? { name: v.members[0].user.name, email: v.members[0].user.email } : null,
      progress: progress(v.id), work: workOf(work, v.id),
    })),
  };
}

/** Paginated audit trail of one venture, newest first, with staff actor names resolved. */
export async function ventureAudit(staff: Actor, ventureId: string, page = 1, size = 20) {
  requireStaff(staff);
  const p = Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
  const [count, events] = await Promise.all([
    prisma.auditEvent.count({ where: { ventureId } }),
    prisma.auditEvent.findMany({ where: { ventureId }, orderBy: [{ at: "desc" }, { id: "desc" }], skip: (p - 1) * size, take: size }),
  ]);
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set(events.map((e) => e.actorId).filter((x): x is string => !!x))] } }, select: { id: true, name: true, email: true } });
  const who = new Map(people.map((u) => [u.id, u.name ?? u.email]));
  return { count, page: p, pages: Math.max(1, Math.ceil(count / size)), events: events.map((e) => ({ id: e.id, at: e.at, actorType: e.actorType, actor: e.actorId ? who.get(e.actorId) ?? null : null, action: e.action, entityType: e.entityType, reason: typeof (e.meta as { reason?: unknown } | null)?.reason === "string" ? ((e.meta as { reason: string }).reason) : null })) };
}
