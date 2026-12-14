import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** Thrown by services; actions turn it into a message. 404 is used for "not yours" so ids can't be probed. */
export class PortalError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
export const notFound = () => new PortalError("Not found.", 404);

export type Actor = { id: string; role: string };
export type Db = Prisma.TransactionClient | typeof prisma;

export const isStaff = (a: Actor) => a.role === "ADMIN";
export const isFinance = (a: Actor) => a.role === "ADMIN" || a.role === "FINANCE";

export function requireStaff(a: Actor) {
  if (!isStaff(a)) throw new PortalError("Staff access required.", 403);
}
export function requireFinance(a: Actor) {
  if (!isFinance(a)) throw new PortalError("Finance access required.", 403);
}

/**
 * "operational" = the full portal (venture ACTIVE); "onboarding" = billing, messages and documents only, which a founder
 * of a venture still in ONBOARDING may also use. Staff are never limited.
 */
export type Scope = "operational" | "onboarding";

/** True when the actor may see/act inside the venture: staff, or a FOUNDER who is a member of it (and, for operational scope, of an activated venture). */
export async function hasAccess(a: Actor, ventureId: string, db: Db = prisma, scope: Scope = "operational"): Promise<boolean> {
  if (isStaff(a)) return true;
  if (a.role !== "FOUNDER") return false;
  const m = await db.ventureMember.findUnique({ where: { ventureId_userId: { ventureId, userId: a.id } }, select: { venture: { select: { accessState: true, suspendedAt: true } } } });
  if (!m || m.venture.suspendedAt) return false; // a paused venture is closed to its founders on every path
  return scope === "onboarding" || m.venture.accessState === "ACTIVE";
}

/** Membership gate for a venture id the caller supplied directly. */
export async function requireAccess(a: Actor, ventureId: string, db: Db = prisma, scope: Scope = "operational") {
  if (!(await hasAccess(a, ventureId, db, scope))) throw notFound();
}

/** Decisions that belong to the founder (approvals, quote approval). Staff cannot decide for them. */
export async function requireMember(a: Actor, ventureId: string, db: Db = prisma) {
  if (a.role !== "FOUNDER" || !(await hasAccess(a, ventureId, db))) throw notFound();
}

/** Venture ids a founder belongs to (portal home). */
export const ventureIdsOf = async (a: Actor) =>
  (await prisma.ventureMember.findMany({ where: { userId: a.id }, select: { ventureId: true } })).map((m) => m.ventureId);

/**
 * Loads a tenant row by id and verifies the actor's access via the row's ventureId. A missing row and a row
 * in someone else's venture are indistinguishable (404). Use for every id that comes from a client.
 */
export async function scoped<T extends { ventureId: string }>(a: Actor, load: () => Promise<T | null>, db: Db = prisma, scope: Scope = "operational"): Promise<T> {
  const row = await load();
  if (!row || !(await hasAccess(a, row.ventureId, db, scope))) throw notFound();
  return row;
}

export function audit(
  db: Db,
  e: { actor: Actor | "SYSTEM" | "PUBLIC"; ventureId?: string | null; action: string; entityType: string; entityId: string; meta?: Prisma.InputJsonValue },
) {
  const type = typeof e.actor === "string" ? e.actor : e.actor.role === "FOUNDER" ? "FOUNDER" : "STAFF";
  return db.auditEvent.create({
    data: {
      actorType: type,
      actorId: typeof e.actor === "string" ? null : e.actor.id,
      ventureId: e.ventureId ?? null,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId,
      meta: e.meta ?? {},
    },
  });
}

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");
export const newRef = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;

export const positiveInt = (v: unknown, max = 1_000_000, what = "quantity") => {
  const n = typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > max) throw new PortalError(`Enter a whole ${what} between 1 and ${max.toLocaleString("en-US")}.`);
  return n;
};
export const text = (v: unknown, min: number, max: number, what: string) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  if (s.length < min) throw new PortalError(`Please enter ${what}${min > 1 ? ` (at least ${min} characters)` : ""}.`);
  return s;
};
