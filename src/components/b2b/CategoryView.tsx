import Link from "next/link";
import B2BCard from "@/components/b2b/B2BCard";
import { quoteBtn } from "@/components/b2b/styles";
import ShopHeader from "@/components/shop/ShopHeader";
import { b2bCategory, b2bSubcategory, type B2BListing } from "@/lib/b2b/taxonomy";

/** Category (or subcategory) listing page with subcategory navigation and an honest empty state. */
export default function CategoryView({
  category,
  sub,
  products,
  counts,
}: {
  category: string;
  sub?: string;
  products: B2BListing[];
  counts: Record<string, number>;
}) {
  const cat = b2bCategory(category)!;
  const subcat = sub ? b2bSubcategory(category, sub) : undefined;
  const title = subcat?.label ?? cat.label;
  const [first, ...rest] = title.split(" ");
  return (
    <>
      <ShopHeader
        eyebrow={`B2B · ${products.length} ${products.length === 1 ? "listing" : "listings"}`}
        title={rest.length ? first : title}
        italic={rest.length ? rest.join(" ") : undefined}
        blurb={cat.blurb}
        crumbs={[
          { href: "/b2b", label: "B2B" },
          { href: `/b2b/${cat.slug}`, label: cat.label },
          ...(subcat ? [{ href: `/b2b/${cat.slug}/${subcat.slug}`, label: subcat.label }] : []),
        ]}
      />

      {cat.subcategories.length > 0 && (
        <nav aria-label={`${cat.label} subcategories`} className="mx-auto w-full max-w-[1500px] px-5 pb-10 md:px-10">
          <ul className="flex flex-wrap gap-2">
            {[{ slug: "", label: `All ${cat.label}` }, ...cat.subcategories].map((s) => {
              const active = (sub ?? "") === s.slug;
              const n = counts[s.slug ? `${cat.slug}/${s.slug}` : cat.slug] ?? 0;
              return (
                <li key={s.slug || "all"}>
                  <Link
                    href={s.slug ? `/b2b/${cat.slug}/${s.slug}` : `/b2b/${cat.slug}`}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex items-center gap-2 border px-4 py-2 font-display text-[10px] uppercase tracking-[0.22em] transition-colors ${
                      active ? "border-ink bg-ink text-canvas" : "border-hairline text-taupe hover:border-cognac hover:text-cognac"
                    }`}
                  >
                    {s.label}
                    <span className="tabular-nums opacity-70">{n}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <section className="mx-auto w-full max-w-[1500px] px-5 pb-28 md:px-10">
        {products.length ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p, i) => <B2BCard key={p.slug} product={p} priority={i < 4} />)}
          </div>
        ) : (
          <div className="border border-hairline bg-cream px-6 py-16 text-center md:py-24">
            <h2 className="font-serif text-3xl font-light md:text-4xl">
              {title} <em className="text-cognac">on request.</em>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-taupe">
              We are preparing this part of the B2B catalogue. Tell us what you need and the Hittica team will respond with options and a quote.
            </p>
            <div className="mt-8 flex justify-center">
              <Link href="/b2b/quote" className={quoteBtn}>Request a quote</Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
