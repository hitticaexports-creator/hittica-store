import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import WhatsAppButton from "@/components/b2b/WhatsAppButton";
import { publicUrl } from "@/lib/b2b/whatsapp";
import { quoteBtn, waBtn } from "@/components/b2b/styles";
import { b2bCategory, b2bSubcategory, type B2BDetail } from "@/lib/b2b/taxonomy";

/**
 * B2B product page body — image + buyer summary first, then description, highlights,
 * specifications and customization (empty sections are omitted). Shared by the public page
 * and the admin draft preview. There is deliberately no price, cart or checkout here.
 */
export default function B2BProductView({ product, preview = false }: { product: B2BDetail; preview?: boolean }) {
  const cat = b2bCategory(product.category);
  const sub = product.subcategory ? b2bSubcategory(product.category, product.subcategory) : null;
  const href = `/b2b/product/${product.slug}`;
  return (
    <>
      <div className="mx-auto w-full max-w-[1500px] px-5 pt-28 md:px-10 md:pt-32">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
            <li><Link href="/b2b" className="hover:text-cognac">B2B</Link></li>
            {cat && (
              <li className="flex items-center gap-2"><span aria-hidden>/</span>
                <Link href={`/b2b/${cat.slug}`} className="hover:text-cognac">{cat.label}</Link>
              </li>
            )}
            {cat && sub && (
              <li className="flex items-center gap-2"><span aria-hidden>/</span>
                <Link href={`/b2b/${cat.slug}/${sub.slug}`} className="hover:text-cognac">{sub.label}</Link>
              </li>
            )}
          </ol>
        </nav>
      </div>

      <section className="mx-auto grid w-full max-w-[1500px] gap-10 px-5 pb-16 pt-8 md:px-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
        <div className="relative aspect-[64/85] w-full max-w-[640px] justify-self-center overflow-hidden bg-stone shadow-studio lg:sticky lg:top-28 lg:self-start">
          <ProductImage src={product.image} alt={product.title} fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="object-contain" />
        </div>

        <div className="min-w-0">
          {preview && (
            <p className="mb-6 border border-brass/60 bg-cream px-4 py-3 font-display text-[10px] uppercase tracking-[0.26em] text-cognac">
              Draft preview — this is how the page will look once published.
            </p>
          )}
          <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">
            {[cat?.label, sub?.label].filter(Boolean).join(" · ")}
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.5rem,5vw,4.5rem)] font-light leading-[0.98] tracking-[-0.01em]">{product.title}</h1>
          <p className="mt-3 font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Hittica reference {product.reference}</p>
          <p className="mt-8 max-w-xl text-base leading-relaxed text-ink/85">{product.summary}</p>

          {!preview && (
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/b2b/quote?product=${product.reference}`} className={quoteBtn}>Request a quote</Link>
              <WhatsAppButton className={waBtn} message={{ title: product.title, reference: product.reference, url: publicUrl(href) }} />
            </div>
          )}
          <p className="mt-4 max-w-md text-xs leading-relaxed text-taupe">
            Wholesale and private-label enquiries only. Pricing, minimum quantities, sample timing and production timing are confirmed in your quote.
          </p>

          <div className="mt-12 space-y-12 border-t border-hairline pt-10">
            <Section title="Description">
              {product.description.split(/\n{2,}/).map((p, i) => (
                <p key={i} className="max-w-2xl text-sm leading-[1.8] text-ink/80">{p}</p>
              ))}
            </Section>
            {product.highlights.length > 0 && (
              <Section title="Highlights">
                <ul className="max-w-2xl space-y-2.5 text-sm leading-relaxed text-ink/80">
                  {product.highlights.map((h) => (
                    <li key={h} className="flex gap-3"><span aria-hidden className="mt-2 h-px w-4 shrink-0 bg-brass" />{h}</li>
                  ))}
                </ul>
              </Section>
            )}
            {product.specifications.length > 0 && (
              <Section title="Specifications">
                <dl className="max-w-2xl divide-y divide-hairline border-y border-hairline text-sm">
                  {product.specifications.map((s) => (
                    <div key={s.label} className="grid grid-cols-[1fr_1.6fr] gap-4 py-3">
                      <dt className="text-taupe">{s.label}</dt>
                      <dd className="text-ink">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}
            {product.customization.length > 0 && (
              <Section title="Customization">
                <ul className="max-w-2xl space-y-2.5 text-sm leading-relaxed text-ink/80">
                  {product.customization.map((c) => (
                    <li key={c} className="flex gap-3"><span aria-hidden className="mt-2 h-px w-4 shrink-0 bg-brass" />{c}</li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-[10px] uppercase tracking-[0.34em] text-cognac">{title}</h2>
      {children}
    </section>
  );
}
