import { expireTags, withAdmin } from "@/lib/admin/api";
import { deleteUploads } from "@/lib/admin/images.server";
import { ListingError, parseCategory, parseListingCopy } from "@/lib/b2b/listing.server";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/**
 * PATCH { action: "publish" | "unpublish" }                    → explicit publication control
 * PATCH { title, summary, description, highlights, customization,
 *         specifications, category, subcategory }              → edit the public copy
 * DELETE                                                       → remove a listing (and its photo)
 *
 * Copy is validated with the same rules the importer uses, so a draft can't be published
 * with supplier, price or contact details in it.
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/b2b/products/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    if (!body) return fail("Invalid request");
    const current = await prisma.b2BProduct.findUnique({ where: { id } });
    if (!current) return fail("Listing not found.", 404);

    try {
      if (body.action === "publish" || body.action === "unpublish") {
        if (body.action === "publish") {
          // Re-check what is stored before it goes public.
          parseListingCopy({ ...current, specifications: current.specifications });
          parseCategory(current.category, current.subcategory);
        }
        const updated = await prisma.b2BProduct.update({
          where: { id },
          data:
            body.action === "publish"
              ? { status: "PUBLISHED", publishedAt: current.publishedAt ?? new Date() }
              : { status: "DRAFT" },
          select: { id: true, status: true, publishedAt: true },
        });
        expireTags("b2b");
        return json({ ok: true, ...updated });
      }

      const copy = parseListingCopy(body);
      const { category, subcategory } = parseCategory(body.category, body.subcategory);
      await prisma.b2BProduct.update({ where: { id }, data: { ...copy, category, subcategory } });
      expireTags("b2b");
      return json({ ok: true });
    } catch (error) {
      if (error instanceof ListingError) return fail(error.message, 422);
      throw error;
    }
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/admin/b2b/products/[id]">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const current = await prisma.b2BProduct.findUnique({ where: { id }, select: { image: true } });
    if (!current) return fail("Listing not found.", 404);
    await prisma.b2BProduct.delete({ where: { id } });
    await deleteUploads([current.image]);
    expireTags("b2b");
    return json({ ok: true });
  });
}
