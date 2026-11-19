import { isPrismaUnique, withAdmin } from "@/lib/admin/api";
import { parseCouponInput } from "@/lib/admin/coupons.server";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  return withAdmin(async () => {
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const parsed = parseCouponInput(body);
    if (!parsed.ok) return fail(parsed.error, 422);
    try {
      const c = await prisma.coupon.create({ data: parsed.data, select: { id: true } });
      return json(c, 201);
    } catch (err) {
      if (isPrismaUnique(err)) return fail(`The code ${parsed.data.code} already exists.`, 409);
      throw err;
    }
  });
}
