import { expireTags, isPrismaUnique, withAdmin } from "@/lib/admin/api";
import { parseProductInput, productRollup } from "@/lib/admin/products.server";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** Create a product with its variants. */
export async function POST(req: Request) {
  return withAdmin(async () => {
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const parsed = parseProductInput(body);
    if (!parsed.ok) return fail(parsed.error, 422);
    const { variants, ...p } = parsed.data;

    try {
      const product = await prisma.product.create({
        data: {
          ...p,
          currency: "USD",
          ...productRollup(variants),
          variants: { create: variants.map((v) => ({ color: v.color, size: v.size, sku: v.sku, stock: v.stock })) },
        },
        select: { id: true, slug: true },
      });
      expireTags("products", `product:${product.slug}`);
      return json(product, 201);
    } catch (err) {
      if (isPrismaUnique(err)) return fail("That slug or a SKU is already in use by another product.", 409);
      throw err;
    }
  });
}
