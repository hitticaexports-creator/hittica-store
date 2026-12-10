import { withAdmin } from "@/lib/admin/api";
import { ENQUIRY_STATUSES } from "@/lib/b2b/taxonomy";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** PATCH { status?, internalNote? } — follow-up on a B2B enquiry. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/b2b/enquiries/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    const data: { status?: string; internalNote?: string | null } = {};
    if (body.status !== undefined) {
      if (!ENQUIRY_STATUSES.includes(body.status as (typeof ENQUIRY_STATUSES)[number])) return fail("Unknown status.");
      data.status = body.status as string;
    }
    if (body.internalNote !== undefined) data.internalNote = str(body.internalNote, 2000) || null;
    if (!Object.keys(data).length) return fail("Nothing to update.");

    const found = await prisma.b2BEnquiry.findUnique({ where: { id }, select: { id: true } });
    if (!found) return fail("Enquiry not found.", 404);
    await prisma.b2BEnquiry.update({ where: { id }, data });
    return json({ ok: true });
  });
}
