import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, notFound, requireAccess, requireMember, requireStaff, scoped, text, type Actor } from "@/lib/portal/core";

export const CHANNELS = ["instagram", "facebook", "tiktok", "pinterest"] as const;
export const POST_STATUSES = ["DRAFT", "IN_REVIEW", "APPROVED", "CHANGES_REQUESTED", "POSTED"] as const;

const when = (v: string) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new PortalError("Enter a valid date.");
  return d;
};

/** Staff draft the calendar; the founder approves each post; "posted" is a manual mark (nothing publishes automatically). */
export async function createPost(staff: Actor, ventureId: string, input: { channel: string; caption: string; scheduledFor: string }) {
  requireStaff(staff);
  const channel = input.channel.toLowerCase();
  if (!(CHANNELS as readonly string[]).includes(channel)) throw new PortalError("Unknown channel.");
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { isDemo: true } });
  if (!v) throw notFound();
  return prisma.$transaction(async (tx) => {
    const p = await tx.socialPost.create({ data: { ventureId, channel, caption: text(input.caption, 3, 2200, "a caption"), scheduledFor: when(input.scheduledFor), isDemo: v.isDemo, createdById: staff.id } });
    await audit(tx, { actor: staff, ventureId, action: "social.created", entityType: "SocialPost", entityId: p.id });
    return p;
  });
}

export async function editPost(staff: Actor, id: string, input: { caption: string; scheduledFor: string }) {
  requireStaff(staff);
  const p = await prisma.socialPost.findUnique({ where: { id } });
  if (!p) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.socialPost.updateMany({ where: { id, status: { in: ["DRAFT", "CHANGES_REQUESTED"] } }, data: { caption: text(input.caption, 3, 2200, "a caption"), scheduledFor: when(input.scheduledFor), status: "DRAFT", comment: null } });
    if (r.count !== 1) throw new PortalError("Only drafts or posts with requested changes can be edited.", 409);
    await audit(tx, { actor: staff, ventureId: p.ventureId, action: "social.edited", entityType: "SocialPost", entityId: id });
  });
}

const move = async (staff: Actor, id: string, from: string[], to: string, action: string) => {
  requireStaff(staff);
  const p = await prisma.socialPost.findUnique({ where: { id } });
  if (!p) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.socialPost.updateMany({ where: { id, status: { in: from } }, data: { status: to } });
    if (r.count !== 1) throw new PortalError(`This post is ${p.status.toLowerCase().replace("_", " ")}; it cannot move to ${to.toLowerCase().replace("_", " ")}.`, 409);
    await audit(tx, { actor: staff, ventureId: p.ventureId, action, entityType: "SocialPost", entityId: id });
  });
};
export const submitPost = (s: Actor, id: string) => move(s, id, ["DRAFT"], "IN_REVIEW", "social.submitted");
export const markPosted = (s: Actor, id: string) => move(s, id, ["APPROVED"], "POSTED", "social.posted");

export async function decidePost(actor: Actor, id: string, decision: "APPROVED" | "CHANGES_REQUESTED", comment?: string | null) {
  const p = await scoped(actor, () => prisma.socialPost.findUnique({ where: { id } }));
  await requireMember(actor, p.ventureId);
  if (decision === "CHANGES_REQUESTED" && !comment?.trim()) throw new PortalError("Say what should change.");
  await prisma.$transaction(async (tx) => {
    const r = await tx.socialPost.updateMany({ where: { id, status: "IN_REVIEW" }, data: { status: decision, comment: comment?.trim().slice(0, 500) || null, decidedAt: new Date() } });
    if (r.count !== 1) throw new PortalError("This post is not waiting for approval.", 409);
    await audit(tx, { actor, ventureId: p.ventureId, action: `social.${decision.toLowerCase()}`, entityType: "SocialPost", entityId: id });
  });
}

export async function loadCalendar(actor: Actor, ventureId: string, f: { month?: string; channel?: string; status?: string } = {}) {
  await requireAccess(actor, ventureId);
  let range = {};
  if (f.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(f.month)) {
    const [y, m] = f.month.split("-").map(Number);
    range = { scheduledFor: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } };
  }
  return prisma.socialPost.findMany({
    where: { ventureId, ...range, ...(f.channel ? { channel: f.channel } : {}), ...(f.status ? { status: f.status } : {}), ...(actor.role === "FOUNDER" ? { status: f.status ?? { not: "DRAFT" } } : {}) },
    orderBy: { scheduledFor: "asc" },
  });
}
