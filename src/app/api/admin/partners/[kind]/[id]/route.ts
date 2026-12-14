import { withAdmin } from "@/lib/admin/api";
import { fail, json, readBody, str } from "@/lib/http";
import { FOUNDER_STATUSES, RFQ_STATUSES } from "@/lib/partners/journey";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ kind: string; id: string }> };

/** Admin: advance a founder application or RFQ (`kind` = founders | rfqs) and/or edit its internal note. */
export async function PATCH(req: Request, { params }: Ctx) {
  return withAdmin(async (admin) => {
    const { kind, id } = await params;
    if (kind !== "founders" && kind !== "rfqs") return fail("Unknown record type.", 404);
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    const statuses: readonly string[] = kind === "founders" ? FOUNDER_STATUSES : RFQ_STATUSES;
    const status = body.status === undefined ? undefined : str(body.status, 20);
    if (status !== undefined && !statuses.includes(status)) return fail("Unknown status.", 422);
    const note = body.internalNote === undefined ? undefined : str(body.internalNote, 2000) || null;

    const entry = (from: string) => ({ at: new Date().toISOString(), from, to: status, by: admin.email ?? "admin" });
    const asLog = (v: unknown) => (Array.isArray(v) ? v : []);

    if (kind === "founders") {
      const row = await prisma.founderApplication.findUnique({ where: { id } });
      if (!row) return fail("Not found.", 404);
      const changed = status !== undefined && status !== row.status;
      const updated = await prisma.founderApplication.update({
        where: { id },
        data: { ...(changed ? { status, history: [...asLog(row.history), entry(row.status)] } : {}), ...(note !== undefined ? { internalNote: note } : {}) },
        select: { id: true, status: true, internalNote: true },
      });
      return json(updated);
    }
    const row = await prisma.partnerRfq.findUnique({ where: { id } });
    if (!row) return fail("Not found.", 404);
    const changed = status !== undefined && status !== row.status;
    const updated = await prisma.partnerRfq.update({
      where: { id },
      data: { ...(changed ? { status, history: [...asLog(row.history), entry(row.status)] } : {}), ...(note !== undefined ? { internalNote: note } : {}) },
      select: { id: true, status: true, internalNote: true },
    });
    return json(updated);
  });
}
