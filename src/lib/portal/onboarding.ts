import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, notFound, requireStaff, text, type Actor, type Db } from "@/lib/portal/core";

/*
 * A founder who accepts an invite gets a limited ONBOARDING session (billing, messages, documents). Operational access
 * (supply, stock, orders, social, analytics, settlements) and the application's PORTAL_ACTIVE status start only when the
 * onboarding invoice is covered by staff-confirmed MANUAL receipts, or an admin records an audited waiver.
 */

/** Application statuses from which a portal may exist. CLOSED / DECLINED are dead ends: no link or payment revives them. */
export const LIVE_APPLICATION = ["PROPOSAL_SIGNED", "INVOICED", "PAID", "PORTAL_ACTIVE"] as const;

export async function applicationEligible(db: Db, applicationId: string | null) {
  if (!applicationId) return true; // venture created without an application (fixtures)
  const app = await db.founderApplication.findUnique({ where: { id: applicationId }, select: { status: true } });
  return !!app && (LIVE_APPLICATION as readonly string[]).includes(app.status);
}

/** Shared by the payment path and the waiver. Must run inside a transaction. */
export async function activateInTx(tx: Db, actor: Actor | "SYSTEM", ventureId: string, via: "PAYMENT" | "WAIVER", reason?: string) {
  const v = await tx.venture.findUnique({ where: { id: ventureId } });
  if (!v) throw notFound();
  if (v.accessState === "ACTIVE") return false;
  if (!(await applicationEligible(tx, v.applicationId))) throw new PortalError("This application is closed or declined; the portal cannot be activated.", 409);
  const claimed = await tx.venture.updateMany({
    where: { id: ventureId, accessState: "ONBOARDING" },
    data: { accessState: "ACTIVE", activatedAt: new Date(), activationVia: via, activatedById: actor === "SYSTEM" ? null : actor.id, waiverReason: via === "WAIVER" ? reason : null },
  });
  if (claimed.count !== 1) return false;
  if (v.applicationId) {
    const app = await tx.founderApplication.findUnique({ where: { id: v.applicationId } });
    if (app && app.status !== "PORTAL_ACTIVE") {
      const log = Array.isArray(app.history) ? app.history : [];
      await tx.founderApplication.update({ where: { id: app.id }, data: { status: "PORTAL_ACTIVE", history: [...log, { at: new Date().toISOString(), from: app.status, to: "PORTAL_ACTIVE", by: `portal-activation:${via.toLowerCase()}` }] as never } });
    }
  }
  await audit(tx, { actor, ventureId, action: via === "WAIVER" ? "venture.activated_by_waiver" : "venture.activated_by_payment", entityType: "Venture", entityId: ventureId, meta: reason ? { reason } : {} });
  return true;
}

/** Explicit, audited exception: Hittica agrees to open the operational portal without a confirmed onboarding payment. ADMIN only. */
export async function waiveOnboarding(admin: Actor, ventureId: string, reason: string) {
  requireStaff(admin);
  const why = text(reason, 15, 300, "a reason (15+ characters)");
  return prisma.$transaction(async (tx) => {
    const done = await activateInTx(tx, admin, ventureId, "WAIVER", why);
    if (!done) throw new PortalError("This venture is already active.", 409);
  });
}
