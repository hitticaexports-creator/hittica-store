import "server-only";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { FOUNDER_STATUSES, founderStatusLabel } from "@/lib/partners/journey";
import { PortalError, audit, newToken, requireStaff, sha256, text, type Actor } from "@/lib/portal/core";

/** Qualified = proposal signed or later. Status clicks never grant access; only an explicit invite + acceptance does. */
export const QUALIFIED = ["PROPOSAL_SIGNED", "INVOICED", "PAID"] as const;

const DEFAULT_MILESTONES = [
  ["Discovery complete", "DONE"], ["Proposal signed", "DONE"], ["Brand identity approved", "PENDING"], ["First samples approved", "PENDING"],
  ["Packaging approved", "PENDING"], ["Store live", "PENDING"], ["First shipment received", "PENDING"],
] as const;

const DAY = 86_400_000;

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
  if (!(await prisma.venture.findUnique({ where: { id: ventureId }, select: { id: true } }))) throw new PortalError("Venture not found.", 404);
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
  const v = await prisma.venture.findUnique({ where: { id: link.ventureId }, select: { name: true } });
  return v ? { email: link.email!, venture: v.name } : null;
}

/** Onboarding: creates the FOUNDER account + OWNER membership, then (and only then) moves the application to Portal active. */
export async function acceptInvite(token: string, name: string, password: string) {
  const link = await openLink(token, "INVITE");
  if (!link?.ventureId || !link.email) throw new PortalError("This invitation is no longer valid. Ask Hittica for a new one.", 410);
  const fullName = text(name, 2, 100, "your name");
  if (password.length < 10) throw new PortalError("Choose a password of at least 10 characters.");
  if (await prisma.user.findUnique({ where: { email: link.email }, select: { id: true } })) {
    throw new PortalError("An account already exists for this email. Ask Hittica to link it to the venture.", 409);
  }
  const passwordHash = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    // Claim the link first: a second concurrent accept sees count 0.
    const claimed = await tx.accessLink.updateMany({ where: { id: link.id, usedAt: null, revokedAt: null }, data: { usedAt: new Date(), lastUsedAt: new Date() } });
    if (claimed.count !== 1) throw new PortalError("This invitation has already been used.", 410);
    const user = await tx.user.create({ data: { email: link.email!, name: fullName, passwordHash, role: "FOUNDER", emailVerified: new Date() } });
    await tx.ventureMember.create({ data: { ventureId: link.ventureId!, userId: user.id, role: "OWNER" } });
    const venture = await tx.venture.findUnique({ where: { id: link.ventureId! } });
    if (venture?.applicationId) {
      const app = await tx.founderApplication.findUnique({ where: { id: venture.applicationId } });
      if (app && (FOUNDER_STATUSES as readonly string[]).includes(app.status) && app.status !== "PORTAL_ACTIVE") {
        const log = Array.isArray(app.history) ? app.history : [];
        await tx.founderApplication.update({
          where: { id: app.id },
          data: { status: "PORTAL_ACTIVE", history: [...log, { at: new Date().toISOString(), from: app.status, to: "PORTAL_ACTIVE", by: "portal-onboarding" }] as never },
        });
      }
    }
    await audit(tx, { actor: { id: user.id, role: "FOUNDER" }, ventureId: link.ventureId, action: "invite.accepted", entityType: "User", entityId: user.id });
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
