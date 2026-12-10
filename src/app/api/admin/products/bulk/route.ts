import { expireTags, withAdmin } from "@/lib/admin/api";
import { CATEGORIES } from "@/lib/categories";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const MAX_IDS = 1000;

/**
 * Bulk product actions for the admin table (retail products only).
 *   { action: "delete", ids: [...] }                       → delete the chosen products
 *   { action: "deleteAll", confirm: "DELETE ALL" }         → delete every product
 *   { action: "update", ids: [...], changes: {
 *       isActive?, featured?, heroFeatured?: boolean,
 *       category?: "BELTS" | …,
 *       price?: { mode: "set", usd: number } | { mode: "percent", value: number }   // −90…+500 %
 *   } }
 * Past orders keep their line snapshots (productId becomes null), so deleting never alters order history.
 */
export async function POST(req: Request) {
  return withAdmin(async () => {
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    if (body.action === "deleteAll") {
      if (body.confirm !== "DELETE ALL") return fail('Type DELETE ALL to confirm.', 422);
      const { count } = await prisma.product.deleteMany({});
      expireTags("products");
      return json({ ok: true, deleted: count });
    }

    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((v): v is string => typeof v === "string"))] : [];
    if (!ids.length) return fail("Select at least one product.", 422);
    if (ids.length > MAX_IDS) return fail(`Select at most ${MAX_IDS} products at a time.`, 422);
    const found = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, price: true, compareAt: true } });
    if (!found.length) return fail("None of those products exist any more.", 404);
    const tags = ["products", ...found.map((p) => `product:${p.slug}`)];

    if (body.action === "delete") {
      const { count } = await prisma.product.deleteMany({ where: { id: { in: found.map((p) => p.id) } } });
      expireTags(...tags);
      return json({ ok: true, deleted: count });
    }

    if (body.action === "update") {
      const c = (body.changes ?? {}) as Record<string, unknown>;
      const data: { isActive?: boolean; featured?: boolean; heroFeatured?: boolean; category?: (typeof CATEGORIES)[number]["key"] } = {};
      for (const k of ["isActive", "featured", "heroFeatured"] as const) if (typeof c[k] === "boolean") data[k] = c[k] as boolean;
      if (c.category !== undefined) {
        const cat = CATEGORIES.find((x) => x.key === c.category);
        if (!cat) return fail("Unknown category.", 422);
        data.category = cat.key;
      }

      let priceFor: ((p: { price: number; compareAt: number | null }) => { price: number; compareAt: number | null }) | null = null;
      const price = c.price as { mode?: string; usd?: unknown; value?: unknown } | undefined;
      if (price) {
        if (price.mode === "set") {
          const usd = Number(price.usd);
          if (!Number.isFinite(usd) || usd < 1 || usd > 100_000) return fail("Enter a price between $1 and $100,000.", 422);
          const cents = Math.round(usd * 100);
          // A "was" price at or below the new price would be misleading, so it is cleared.
          priceFor = (p) => ({ price: cents, compareAt: p.compareAt && p.compareAt > cents ? p.compareAt : null });
        } else if (price.mode === "percent") {
          const pct = Number(price.value);
          if (!Number.isFinite(pct) || pct < -90 || pct > 500 || pct === 0) return fail("Enter a percentage change between −90 and +500 (not 0).", 422);
          priceFor = (p) => ({
            price: Math.max(100, Math.round(p.price * (1 + pct / 100))),
            compareAt: p.compareAt ? Math.max(100, Math.round(p.compareAt * (1 + pct / 100))) : null,
          });
        } else return fail("Unknown price change.", 422);
      }

      if (!Object.keys(data).length && !priceFor) return fail("Choose at least one change.", 422);
      await prisma.$transaction(
        found.map((p) => prisma.product.update({ where: { id: p.id }, data: { ...data, ...(priceFor ? priceFor(p) : {}) } })),
      );
      expireTags(...tags);
      return json({ ok: true, updated: found.length });
    }

    return fail("Unknown action.", 422);
  });
}
