import { withAdmin } from "@/lib/admin/api";
import { fail, json, readBody, str } from "@/lib/http";
import { allowedFounderTargets, allowedRfqTargets } from "@/lib/partners/journey";
import type { InputJsonValue } from "@/generated/prisma/internal/prismaNamespace";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ kind: string; id: string }> };
const log = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Admin: move a founder application or RFQ (`kind` = founders | rfqs) along its journey and/or edit the
 * internal note. Transitions are forward-only (see journey.ts); the write is a compare-and-set on
 * `updatedAt` so a stale or concurrent click fails with 409, and the status change and its audit
 * entry land in the same single UPDATE (no state without history).
 */
export async function PATCH(req: Request, { params }: Ctx) {
  return withAdmin(async (admin) => {
    const { kind, id } = await params;
    if (kind !== "founders" && kind !== "rfqs") return fail("Unknown record type.", 404);
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const status = body.status === undefined ? undefined : str(body.status, 20);
    const note = body.internalNote === undefined ? undefined : str(body.internalNote, 2000) || null;
    if (status === undefined && note === undefined) return fail("Nothing to change.", 422);

    const row = kind === "founders"
      ? await prisma.founderApplication.findUnique({ where: { id }, select: { status: true, history: true, updatedAt: true } })
      : await prisma.partnerRfq.findUnique({ where: { id }, select: { status: true, history: true, updatedAt: true } });
    if (!row) return fail("Not found.", 404);

    const moving = status !== undefined && status !== row.status;
    if (moving) {
      const allowed: readonly string[] = kind === "founders" ? allowedFounderTargets(row.status) : allowedRfqTargets(row.status);
      if (!allowed.includes(status)) {
        const why = kind === "founders" && (status === "PAID" || status === "PORTAL_ACTIVE")
          ? "Payment and portal access cannot be set by hand; they follow payment reconciliation and portal provisioning."
          : `Cannot move from ${row.status} to ${status}.`;
        return fail(why, 422);
      }
    }
    const at = new Date().toISOString();
    const by = admin.email ?? "admin";
    const history = [
      ...log(row.history),
      ...(moving ? [{ at, from: row.status, to: status, by }] : []),
      ...(note !== undefined ? [{ at, note: "internal note updated", by }] : []),
    ];
    const data = { history: history as unknown as InputJsonValue, ...(moving ? { status } : {}), ...(note !== undefined ? { internalNote: note } : {}) };

    const result = kind === "founders"
      ? await prisma.founderApplication.updateMany({ where: { id, updatedAt: row.updatedAt }, data })
      : await prisma.partnerRfq.updateMany({ where: { id, updatedAt: row.updatedAt }, data });
    if (result.count !== 1) return fail("This record changed while you were editing. Reload and try again.", 409);
    return json({ id, status: moving ? status : row.status });
  });
}
