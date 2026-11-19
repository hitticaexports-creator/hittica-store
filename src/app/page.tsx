import Hero3DShowcase from "@/components/Hero3DShowcase";
import { getFeaturedProducts } from "@/lib/products";

export default async function Home() {
  const featured = await getFeaturedProducts(3);

  return (
    <main className="flex flex-1 flex-col">
      <Hero3DShowcase products={featured} />
    </main>
  );
}
