import { expireTags, isPrismaUnique, withAdmin } from "@/lib/admin/api";
import { parseProductInput, productRollup } from "@/lib/admin/products.server";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** Full update: product fields + variant list (variants missing from the list are removed). */
export async function PUT(req: Request, ctx: RouteContext<"/api/admin/products/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const existing = await prisma.product.findUnique({
      where: { id },
      select: { slug: true, color: true, groupedImportId: true, variants: { select: { id: true } } },
    });
    if (!existing) return fail("Product not found.", 404);

    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const parsed = parseProductInput(body, existing.groupedImportId ? 240 : 12);
    if (!parsed.ok) return fail(parsed.error, 422);
    const { variants, ...p } = parsed.data;

    const ownIds = new Set(existing.variants.map((v) => v.id));
    const kept = variants.filter((v): v is typeof v & { id: string } => !!v.id && ownIds.has(v.id));
    const added = variants.filter((v) => !v.id || !ownIds.has(v.id));

    try {
      await prisma.$transaction(async (tx) => {
        await tx.productVariant.deleteMany({ where: { productId: id, id: { notIn: kept.map((v) => v.id) } } });
        // Park kept rows on temporary keys first so swapped SKUs / color-size combos don't collide mid-update.
        for (const v of kept) {
          await tx.productVariant.update({ where: { id: v.id }, data: { sku: `TMP-${v.id}`, color: `tmp-${v.id}` } });
        }
        for (const v of kept) {
          await tx.productVariant.update({
            where: { id: v.id },
            data: { sku: v.sku, color: v.color, size: v.size, stock: v.stock },
          });
        }
        if (added.length) {
          await tx.productVariant.createMany({
            data: added.map((v) => ({ productId: id, color: v.color, size: v.size, sku: v.sku, stock: v.stock })),
          });
        }
        // Keep the product's default color (card photo + first color shown) unless it was removed;
        // the editor lists variants alphabetically, so "first variant" would silently change it.
        const rollup = productRollup(variants);
        if (existing.color && variants.some((v) => v.color === existing.color)) rollup.color = existing.color;
        await tx.product.update({ where: { id }, data: { ...p, ...rollup } });
      });
    } catch (err) {
      if (isPrismaUnique(err)) return fail("That slug or a SKU is already in use by another product.", 409);
      throw err;
    }

    expireTags("products", `product:${existing.slug}`, `product:${p.slug}`);
    const fresh = await prisma.productVariant.findMany({
      where: { productId: id },
      orderBy: [{ color: "asc" }, { size: "asc" }],
      select: { id: true, color: true, size: true, sku: true, stock: true },
    });
    return json({ id, slug: p.slug, variants: fresh });
  });
}

/** Quick toggles from the table: { featured?, heroFeatured?, isActive? } */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/products/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const data: { featured?: boolean; heroFeatured?: boolean; isActive?: boolean } = {};
    for (const k of ["featured", "heroFeatured", "isActive"] as const) {
      if (typeof body[k] === "boolean") data[k] = body[k] as boolean;
    }
    if (!Object.keys(data).length) return fail("Nothing to update.");
    const product = await prisma.product.update({ where: { id }, data, select: { slug: true } }).catch(() => null);
    if (!product) return fail("Product not found.", 404);
    expireTags("products", `product:${product.slug}`);
    return json({ ok: true });
  });
}

/** Permanent delete. Past orders keep their line snapshots (productId becomes null). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/admin/products/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const product = await prisma.product.delete({ where: { id }, select: { slug: true } }).catch(() => null);
    if (!product) return fail("Product not found.", 404);
    expireTags("products", `product:${product.slug}`);
    return json({ ok: true });
  });
}
