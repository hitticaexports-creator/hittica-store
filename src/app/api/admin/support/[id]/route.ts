import { withAdmin } from "@/lib/admin/api";
import { TICKET_PRIORITIES, TICKET_STATUSES, type TicketPriorityKey, type TicketStatusKey } from "@/lib/admin/constants";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const isDone = (s: string) => s === "RESOLVED" || s === "CLOSED";

/**
 * POST — add an admin reply: { body, status? }.
 * A reply on an OPEN ticket moves it to IN_PROGRESS unless a status is given.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/support/[id]">) {
  return withAdmin(async (admin) => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const text = str(body.body, 4000);
    if (text.length < 2) return fail("Write a reply first.");

    const ticket = await prisma.supportTicket.findUnique({ where: { id }, select: { status: true } });
    if (!ticket) return fail("Ticket not found.", 404);

    let status = ticket.status as TicketStatusKey;
    if (body.status !== undefined) {
      if (!TICKET_STATUSES.includes(body.status as TicketStatusKey)) return fail("Unknown status.");
      status = body.status as TicketStatusKey;
    } else if (status === "OPEN") {
      status = "IN_PROGRESS";
    }

    const [reply] = await prisma.$transaction([
      prisma.ticketReply.create({ data: { ticketId: id, authorId: admin.id, fromAdmin: true, body: text } }),
      prisma.supportTicket.update({
        where: { id },
        data: { status, resolvedAt: isDone(status) ? new Date() : null },
      }),
    ]);
    return json({ id: reply.id, status }, 201);
  });
}

/** PATCH — { status?, priority? } */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/support/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    const data: { status?: TicketStatusKey; priority?: TicketPriorityKey; resolvedAt?: Date | null } = {};
    if (body.status !== undefined) {
      if (!TICKET_STATUSES.includes(body.status as TicketStatusKey)) return fail("Unknown status.");
      data.status = body.status as TicketStatusKey;
      data.resolvedAt = isDone(data.status) ? new Date() : null;
    }
    if (body.priority !== undefined) {
      if (!TICKET_PRIORITIES.includes(body.priority as TicketPriorityKey)) return fail("Unknown priority.");
      data.priority = body.priority as TicketPriorityKey;
    }
    if (!Object.keys(data).length) return fail("Nothing to update.");

    const t = await prisma.supportTicket.update({ where: { id }, data, select: { status: true, priority: true } }).catch(() => null);
    if (!t) return fail("Ticket not found.", 404);
    return json(t);
  });
}
