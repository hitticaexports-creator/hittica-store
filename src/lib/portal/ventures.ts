import "server-only";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { founderStatusLabel } from "@/lib/partners/journey";
import { PortalError, audit, newToken, requireAccess, requireStaff, sha256, text, type Actor } from "@/lib/portal/core";
import { applicationEligible } from "@/lib/portal/onboarding";

/** Qualified = proposal signed or later. Status clicks never grant access; only an explicit invite + acceptance does. */
export const QUALIFIED = ["PROPOSAL_SIGNED", "INVOICED", "PAID"] as const;

const DEFAULT_MILESTONES = [
  ["Discovery complete", "DONE"], ["Proposal signed", "DONE"], ["Brand identity approved", "PENDING"], ["First samples approved", "PENDING"],
  ["Packaging approved", "PENDING"], ["Store live", "PENDING"], ["First shipment received", "PENDING"],
] as const;

const DAY = 86_400_000;
/** A founder login is a separate FOUNDER-role account. An existing retail account (single role per user) is never converted or silently linked: use a different email. */
const EXISTING_ACCOUNT = "That email already has a Hittica account. Portal accounts are separate from retail accounts, so invite a different email address.";

export async function createVenture(staff: Actor, applicationId: string) {
  requireStaff(staff);
  const app = await prisma.founderApplication.findUnique({ where: { id: applicationId } });
  if (!app) throw new PortalError("Application not found.", 404);
  if (!(QUALIFIED as readonly string[]).includes(app.status)) {
    throw new PortalError(`Only applications at Proposal signed or later can be given a portal (this one is ${founderStatusLabel(app.status)}).`, 422);
  }
  if (await prisma.venture.findUnique({ where: { applicationId } })) throw new PortalError("This application already has a venture.", 409);
  return prisma.$transaction(async (tx) => {
    const v = await tx.venture.create({ data: { name: app.brandName || app.fullName, applicationId, isDemo: app.isTest } });
    await tx.milestone.createMany({
      data: DEFAULT_MILESTONES.map(([title, status], i) => ({ ventureId: v.id, title, status, sortOrder: i, completedAt: status === "DONE" ? new Date() : null })),
    });
    await audit(tx, { actor: staff, ventureId: v.id, action: "venture.created", entityType: "Venture", entityId: v.id, meta: { applicationId } });
    return v;
  });
}

/** One open invite per venture+email; the raw token is returned once and only its hash is stored. */
export async function createInvite(staff: Actor, ventureId: string, email: string) {
  requireStaff(staff);
  const mail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) throw new PortalError("Enter a valid email address.");
  const venture = await prisma.venture.findUnique({ where: { id: ventureId }, select: { id: true, applicationId: true } });
  if (!venture) throw new PortalError("Venture not found.", 404);
  if (!(await applicationEligible(prisma, venture.applicationId))) throw new PortalError("This application is closed or declined; no invitation can be created.", 409);
  if (await prisma.user.findUnique({ where: { email: mail }, select: { id: true } })) throw new PortalError(EXISTING_ACCOUNT, 409);
  const token = newToken();
  await prisma.$transaction(async (tx) => {
    await tx.accessLink.updateMany({ where: { kind: "INVITE", ventureId, email: mail, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    const link = await tx.accessLink.create({ data: { kind: "INVITE", tokenHash: sha256(token), ventureId, email: mail, expiresAt: new Date(Date.now() + 7 * DAY), createdById: staff.id } });
    await audit(tx, { actor: staff, ventureId, action: "invite.created", entityType: "AccessLink", entityId: link.id, meta: { email: mail } });
  });
  return { token, path: `/portal/accept/${token}` };
}

export async function revokeLink(staff: Actor, linkId: string) {
  requireStaff(staff);
  const link = await prisma.accessLink.findUnique({ where: { id: linkId } });
  if (!link) throw new PortalError("Link not found.", 404);
  await prisma.$transaction(async (tx) => {
    await tx.accessLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
    await audit(tx, { actor: staff, ventureId: link.ventureId, action: "link.revoked", entityType: "AccessLink", entityId: linkId, meta: { kind: link.kind } });
  });
}

const openLink = async (token: string, kind: "INVITE" | "STATUS") => {
  const link = token.length >= 20 ? await prisma.accessLink.findUnique({ where: { tokenHash: sha256(token) } }) : null;
  if (!link || link.kind !== kind || link.revokedAt || link.expiresAt < new Date() || (kind === "INVITE" && link.usedAt)) return null;
  return link;
};

export async function inviteDetails(token: string) {
  const link = await openLink(token, "INVITE");
  if (!link?.ventureId) return null;
  const v = await prisma.venture.findUnique({ where: { id: link.ventureId }, select: { name: true, applicationId: true, suspendedAt: true } });
  if (!v || v.suspendedAt || !(await applicationEligible(prisma, v.applicationId))) return null;
  return v ? { email: link.email!, venture: v.name } : null;
}

/**
 * Creates the FOUNDER account + OWNER membership in a limited ONBOARDING session. Link validity (unused, unrevoked,
 * unexpired) and the application's eligibility are re-checked inside the transaction, so a stale link can never revive a
 * CLOSED or DECLINED application. Operational access and PORTAL_ACTIVE come later (see onboarding.ts).
 */
export async function acceptInvite(token: string, name: string, password: string) {
  const link = await openLink(token, "INVITE");
  if (!link?.ventureId || !link.email) throw new PortalError("This invitation is no longer valid. Ask Hittica for a new one.", 410);
  const fullName = text(name, 2, 100, "your name");
  if (password.length < 10) throw new PortalError("Choose a password of at least 10 characters.");
  const passwordHash = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const venture = await tx.venture.findUnique({ where: { id: link.ventureId! } });
    if (!venture || venture.suspendedAt || !(await applicationEligible(tx, venture.applicationId))) throw new PortalError("This invitation is no longer valid. Ask Hittica for a new one.", 410);
    // Claim the link first; expiry and revocation are part of the claim, so a second or late accept sees count 0.
    const claimed = await tx.accessLink.updateMany({ where: { id: link.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { usedAt: now, lastUsedAt: now } });
    if (claimed.count !== 1) throw new PortalError("This invitation is no longer valid or has already been used.", 410);
    if (await tx.user.findUnique({ where: { email: link.email! }, select: { id: true } })) throw new PortalError(EXISTING_ACCOUNT, 409);
    const user = await tx.user.create({ data: { email: link.email!, name: fullName, passwordHash, role: "FOUNDER", emailVerified: now } });
    await tx.ventureMember.create({ data: { ventureId: venture.id, userId: user.id, role: "OWNER" } });
    await audit(tx, { actor: { id: user.id, role: "FOUNDER" }, ventureId: venture.id, action: "invite.accepted", entityType: "User", entityId: user.id, meta: { accessState: venture.accessState } });
    return { email: link.email! };
  });
}

/* ── Application status link: read-only, scoped to one application, revocable ── */

export async function createStatusLink(staff: Actor, applicationId: string) {
  requireStaff(staff);
  if (!(await prisma.founderApplication.findUnique({ where: { id: applicationId }, select: { id: true } }))) throw new PortalError("Application not found.", 404);
  const token = newToken();
  await prisma.$transaction(async (tx) => {
    await tx.accessLink.updateMany({ where: { kind: "STATUS", applicationId, revokedAt: null }, data: { revokedAt: new Date() } });
    const link = await tx.accessLink.create({ data: { kind: "STATUS", tokenHash: sha256(token), applicationId, expiresAt: new Date(Date.now() + 30 * DAY), createdById: staff.id } });
    await audit(tx, { actor: staff, action: "statuslink.created", entityType: "AccessLink", entityId: link.id, meta: { applicationId } });
  });
  return { token, path: `/status/${token}` };
}

/** Public, token-scoped: reference + stage only (no contact details, notes or history). */
export async function statusByToken(token: string) {
  const link = await openLink(token, "STATUS");
  if (!link?.applicationId) return null;
  const app = await prisma.founderApplication.findUnique({ where: { id: link.applicationId }, select: { reference: true, status: true, createdAt: true, updatedAt: true } });
  if (!app) return null;
  await prisma.accessLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } });
  return { reference: app.reference, status: app.status, label: founderStatusLabel(app.status), applied: app.createdAt, updated: app.updatedAt };
}

/* ── Named Hittica manager (the founder's contact) ── */

/** Staff who can be named as a venture's manager. */
export const listManagerCandidates = async (staff: Actor) => (requireStaff(staff), prisma.user.findMany({ where: { role: { in: ["ADMIN", "FINANCE"] } }, select: { id: true, name: true, email: true, role: true }, orderBy: { name: "asc" } }));

export async function assignManager(staff: Actor, ventureId: string, userId: string | null) {
  requireStaff(staff);
  if (userId && !(await prisma.user.findFirst({ where: { id: userId, role: { in: ["ADMIN", "FINANCE"] } }, select: { id: true } }))) throw new PortalError("Choose a Hittica staff member (admin or finance).", 422);
  await prisma.$transaction(async (tx) => {
    const r = await tx.venture.updateMany({ where: { id: ventureId }, data: { managerId: userId } });
    if (r.count !== 1) throw new PortalError("Venture not found.", 404);
    await audit(tx, { actor: staff, ventureId, action: userId ? "manager.assigned" : "manager.cleared", entityType: "Venture", entityId: ventureId, meta: { managerId: userId } });
  });
}

/** The manager's display name for the founder's portal. Name only: no email or other account details. */
export async function loadManager(actor: Actor, ventureId: string) {
  await requireAccess(actor, ventureId, prisma, "onboarding");
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { managerId: true } });
  if (!v?.managerId) return null;
  const u = await prisma.user.findUnique({ where: { id: v.managerId }, select: { name: true } });
  return u?.name ? { name: u.name } : { name: "Your Hittica manager" };
}

/* ── Pause / resume founder access (ADMIN only). Onboarding state, data, finance and admin access are untouched. ── */

/**
 * Locks every founder path of one venture (hasAccess() is the single gate; documents, receipts, pages, actions and sessions all
 * go through it). Idempotent: pausing a paused venture changes nothing and writes no second audit event.
 */
export async function suspendVenture(admin: Actor, ventureId: string, reason: string) {
  requireStaff(admin);
  const why = text(reason, 15, 300, "a reason");
  return prisma.$transaction(async (tx) => {
    if (!(await tx.venture.findUnique({ where: { id: ventureId }, select: { id: true } }))) throw new PortalError("Venture not found.", 404);
    const done = await tx.venture.updateMany({ where: { id: ventureId, suspendedAt: null }, data: { suspendedAt: new Date(), suspendedReason: why, suspendedById: admin.id } });
    if (done.count !== 1) return { changed: false };
    await audit(tx, { actor: admin, ventureId, action: "venture.suspended", entityType: "Venture", entityId: ventureId, meta: { reason: why } });
    return { changed: true };
  });
}

export async function resumeVenture(admin: Actor, ventureId: string, reason: string) {
  requireStaff(admin);
  const why = text(reason, 15, 300, "a reason");
  return prisma.$transaction(async (tx) => {
    const v = await tx.venture.findUnique({ where: { id: ventureId }, select: { suspendedReason: true } });
    if (!v) throw new PortalError("Venture not found.", 404);
    const done = await tx.venture.updateMany({ where: { id: ventureId, suspendedAt: { not: null } }, data: { suspendedAt: null, suspendedReason: null, suspendedById: null } });
    if (done.count !== 1) return { changed: false };
    await audit(tx, { actor: admin, ventureId, action: "venture.resumed", entityType: "Venture", entityId: ventureId, meta: { reason: why, pausedFor: v.suspendedReason ?? null } });
    return { changed: true };
  });
}
