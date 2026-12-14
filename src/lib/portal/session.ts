import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalError, ventureIdsOf, type Actor } from "@/lib/portal/core";

/** The signed-in actor with the role re-read from the database (so a revoked/changed role takes effect immediately). */
export async function currentActor(): Promise<Actor | null> {
  const u = await getCurrentUser();
  if (!u) return null;
  const row = await prisma.user.findUnique({ where: { id: u.id }, select: { id: true, role: true } });
  return row ? { id: row.id, role: row.role } : null;
}

export async function actorOrThrow(): Promise<Actor> {
  const a = await currentActor();
  if (!a) throw new PortalError("Please sign in again.", 401);
  return a;
}

/**
 * Portal page guard: a FOUNDER with a venture. Operational pages need an ACTIVE venture and otherwise send the founder
 * to billing; pass "onboarding" for the pages an ONBOARDING session may use (billing, messages, documents, home).
 */
export async function requirePortal(scope: "operational" | "onboarding" = "operational") {
  const a = await currentActor();
  if (!a || a.role !== "FOUNDER") redirect("/portal/login");
  const [ventureId] = await ventureIdsOf(a);
  if (!ventureId) redirect("/portal/login");
  const v = await prisma.venture.findUnique({ where: { id: ventureId }, select: { accessState: true, suspendedAt: true } });
  if (v?.suspendedAt) redirect("/portal/paused");
  if (scope === "operational" && v?.accessState !== "ACTIVE") redirect("/portal/billing");
  return { actor: a, ventureId, accessState: v?.accessState ?? "ONBOARDING" };
}

/** Admin page guard for the venture workspace (ADMIN only). */
export async function requireStaffPage() {
  const a = await currentActor();
  if (!a || a.role !== "ADMIN") redirect("/login?callbackUrl=%2Fadmin%2Fventures&reason=admin");
  return a;
}

/** Finance console guard: ADMIN or FINANCE only (founders and retail customers are sent to sign in). */
export async function requireFinancePage() {
  const a = await currentActor();
  if (!a || (a.role !== "ADMIN" && a.role !== "FINANCE")) redirect("/login?callbackUrl=%2Ffinance");
  return a;
}
