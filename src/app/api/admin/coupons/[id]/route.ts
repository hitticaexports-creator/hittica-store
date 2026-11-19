import { isPrismaUnique, withAdmin } from "@/lib/admin/api";
import { parseCouponInput } from "@/lib/admin/coupons.server";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** Full update from the coupon form. */
export async function PUT(req: Request, ctx: RouteContext<"/api/admin/coupons/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const parsed = parseCouponInput(body);
    if (!parsed.ok) return fail(parsed.error, 422);
    try {
      await prisma.coupon.update({ where: { id }, data: parsed.data });
      return json({ ok: true });
    } catch (err) {
      if (isPrismaUnique(err)) return fail(`The code ${parsed.data.code} already exists.`, 409);
      if ((err as { code?: string }).code === "P2025") return fail("Coupon not found.", 404);
      throw err;
    }
  });
}

/** Active toggle: { isActive } */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/coupons/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (typeof body?.isActive !== "boolean") return fail("Send { isActive: boolean }.");
    const c = await prisma.coupon.update({ where: { id }, data: { isActive: body.isActive }, select: { isActive: true } }).catch(() => null);
    if (!c) return fail("Coupon not found.", 404);
    return json(c);
  });
}

/** Delete; past orders keep their discount amounts (couponId becomes null). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/admin/coupons/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const c = await prisma.coupon.delete({ where: { id }, select: { id: true } }).catch(() => null);
    if (!c) return fail("Coupon not found.", 404);
    return json({ ok: true });
  });
}
