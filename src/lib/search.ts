import type { ProductCardData } from "@/lib/types";
import { categoryByKey } from "@/lib/categories";

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Simple ranked search across name, category, colors, material and description. */
export function searchProducts(products: ProductCardData[], query: string): ProductCardData[] {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return products;

  const scored = products
    .map((p) => {
      const fields = {
        name: norm(p.name),
        cat: norm(`${p.category} ${categoryByKey(p.category)?.long ?? ""}`),
        colors: norm(p.colors.join(" ")),
        material: norm(p.material ?? ""),
        desc: norm(p.description),
      };
      let score = 0;
      for (const t of terms) {
        let hit = 0;
        if (fields.name.includes(t)) hit = Math.max(hit, fields.name.startsWith(t) ? 6 : 4);
        if (fields.cat.includes(t)) hit = Math.max(hit, 3);
        if (fields.colors.includes(t)) hit = Math.max(hit, 3);
        if (fields.material.includes(t)) hit = Math.max(hit, 2);
        if (fields.desc.includes(t)) hit = Math.max(hit, 1);
        if (!hit) return { p, score: 0 };
        score += hit;
      }
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((x) => x.p);
}
