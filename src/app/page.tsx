import Hero3DShowcase, { type HeroProduct } from "@/components/Hero3DShowcase";
import BestSellers from "@/components/home/BestSellers";
import CategoryShowcase from "@/components/home/CategoryShowcase";
import Craftsmanship from "@/components/home/Craftsmanship";
import Marquee from "@/components/home/Marquee";
import { getAllProducts, getBestSellers, getCategorySummaries } from "@/lib/catalog";

export default async function Home() {
  const [all, bestSellers, categories] = await Promise.all([
    getAllProducts(),
    getBestSellers(8),
    getCategorySummaries(),
  ]);
  // Hero: pieces pinned in the admin ("3D Hero") first, topped up with featured ones.
  const pinned = all.filter((p) => p.heroFeatured);
  const rest = all.filter((p) => p.featured && !p.heroFeatured).sort((a, b) => b.price - a.price);
  const featured = [...pinned, ...rest]
    .slice(0, 3)
    .map(
      (p): HeroProduct => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        color: p.colors[0] ?? null,
        price: p.price,
        image: p.images[0] ?? "",
      }),
    );

  return (
    <main id="main" className="flex flex-1 flex-col">
      <Hero3DShowcase products={featured} />
      <Marquee />
      <CategoryShowcase categories={categories} />
      <BestSellers products={bestSellers} />
      <Craftsmanship />
    </main>
  );
}
