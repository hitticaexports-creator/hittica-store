import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { Suspense } from "react";
import Details from "@/components/product/Details";
import ProductCard from "@/components/product/ProductCard";
import ReviewForm from "@/components/product/ReviewForm";
import VariantPicker from "@/components/product/VariantPicker";
import { ProductColorGallery, ProductColorProvider } from "@/components/product/ProductColorGallery";
import { Eyebrow, Price, Stars } from "@/components/ui/atoms";
import {
  getProductBySlug,
  getProductReviews,
  getProductSlugs,
  getRelatedProducts,
} from "@/lib/catalog";
import { categoryByKey } from "@/lib/categories";

export async function generateStaticParams() {
  return (await getProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  return p ? { title: p.name, description: p.description } : {};
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

async function ProductContent({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [reviews, related] = await Promise.all([
    getProductReviews(product.id),
    getRelatedProducts(product.slug, product.category),
  ]);
  const cat = categoryByKey(product.category);

  const details = [
    { title: "Materials", body: product.material ?? "Full-grain leather." },
    {
      title: "Care",
      body: "Wipe with a dry cloth. Condition with a neutral leather balm every few months, and keep away from direct heat. Patina and small marks are part of the character.",
    },
    {
      title: "Shipping & returns",
      body: "Complimentary worldwide shipping over $250. Every order ships in a cotton dust bag. Unworn pieces can be returned within 30 days.",
    },
    {
      title: "Lifetime warranty",
      body: "If a stitch, edge or piece of hardware ever fails through normal use, we will repair it free of charge for the life of the piece.",
    },
  ];

  return (
    <>
      <div className="mx-auto w-full max-w-[1500px] px-5 pt-28 md:px-10 md:pt-32">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
            <li><Link href="/" className="hover:text-cognac">Home</Link></li>
            <li aria-hidden>/</li>
            <li><Link href={`/shop/${cat?.slug ?? ""}`} className="hover:text-cognac">{cat?.long}</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink/70">{product.name}</li>
          </ol>
        </nav>

        <ProductColorProvider key={product.id} initialColor={product.colors[0] ?? ""} images={product.images} colorImages={product.colorImages}>
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <ProductColorGallery name={product.name} />

          <div className="lg:sticky lg:top-28 lg:self-start">
            <Eyebrow>{cat?.long}</Eyebrow>
            <h1 className="mt-5 font-serif text-[clamp(2.75rem,5vw,4.75rem)] font-light leading-[0.92]">
              {product.name}
            </h1>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Price price={product.price} compareAt={product.compareAt} className="font-display text-base tracking-[0.12em]" />
              {product.rating !== null && (
                <a href="#reviews" className="inline-flex items-center gap-2 text-xs text-taupe hover:text-cognac">
                  <Stars rating={product.rating} />
                  {product.reviewCount} review{product.reviewCount === 1 ? "" : "s"}
                </a>
              )}
            </div>
            <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-ink/70">{product.description}</p>

            <div className="mt-10">
              <VariantPicker product={product} />
            </div>

            <div className="mt-12">
              <Details items={details} />
            </div>
            <p className="mt-6 font-display text-[10px] uppercase tracking-[0.3em] text-taupe/70">SKU {product.sku}</p>
          </div>
        </div>
        </ProductColorProvider>
      </div>

      {/* Reviews */}
      <section id="reviews" aria-labelledby="reviews-title" className="mx-auto mt-32 w-full max-w-[1500px] scroll-mt-28 px-5 md:px-10">
        <div className="grid grid-cols-1 gap-12 border-t border-hairline pt-16 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div>
            <Eyebrow>Verified reviews</Eyebrow>
            <h2 id="reviews-title" className="mt-5 font-serif text-5xl font-light">
              {product.rating !== null ? (
                <>
                  {product.rating.toFixed(1)} <span className="text-2xl text-taupe">/ 5</span>
                </>
              ) : (
                <em>Be the first</em>
              )}
            </h2>
            {product.rating !== null && (
              <div className="mt-3 flex items-center gap-3 text-xs text-taupe">
                <Stars rating={product.rating} size={14} /> {product.reviewCount} review{product.reviewCount === 1 ? "" : "s"}
              </div>
            )}
            <div className="mt-10">
              <ReviewForm productId={product.id} slug={product.slug} />
            </div>
          </div>

          <ul className="divide-y divide-hairline">
            {reviews.length === 0 && (
              <li className="py-10 font-serif text-2xl italic text-taupe">No reviews yet for this piece.</li>
            )}
            {reviews.map((r) => (
              <li key={r.id} className="py-10 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Stars rating={r.rating} size={13} />
                  {r.isVerifiedBuyer && (
                    <span className="inline-flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.25em] text-cognac">
                      <BadgeCheck className="size-3.5" strokeWidth={1.25} /> Verified buyer
                    </span>
                  )}
                </div>
                {r.title && <h3 className="mt-4 font-serif text-2xl">{r.title}</h3>}
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/70">{r.body}</p>
                <p className="mt-4 font-display text-[10px] uppercase tracking-[0.3em] text-taupe/70">
                  {r.author} · {dateFmt.format(new Date(r.createdAt))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section aria-labelledby="related-title" className="mx-auto w-full max-w-[1500px] px-5 py-32 md:px-10">
          <div className="flex items-end justify-between gap-6 border-t border-hairline pt-16">
            <h2 id="related-title" className="font-serif text-[clamp(2.25rem,5vw,4rem)] font-light leading-none">
              You may <em className="text-cognac">also like</em>
            </h2>
            <Link href={`/shop/${cat?.slug ?? ""}`} className="hidden font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac sm:block">
              All {cat?.label.toLowerCase()}
            </Link>
          </div>
          <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-4 md:gap-x-6">
            {related.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function ProductPage(props: PageProps<"/product/[slug]">) {
  return (
    <main id="main" className="flex-1">
      <Suspense fallback={<div className="min-h-[100svh]" />}>
        <ProductContent params={props.params} />
      </Suspense>
    </main>
  );
}
