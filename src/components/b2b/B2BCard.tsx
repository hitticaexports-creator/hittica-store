import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import WhatsAppButton from "@/components/b2b/WhatsAppButton";
import { publicUrl } from "@/lib/b2b/whatsapp";
import { quoteBtn, waBtn } from "@/components/b2b/styles";
import { b2bCategory, b2bSubcategory, type B2BListing } from "@/lib/b2b/taxonomy";

/** Wholesale card: photo, name, Hittica reference, summary and the two enquiry actions. No price. */
export default function B2BCard({ product, priority = false }: { product: B2BListing; priority?: boolean }) {
  const href = `/b2b/product/${product.slug}`;
  const where = [
    b2bCategory(product.category)?.label,
    product.subcategory ? b2bSubcategory(product.category, product.subcategory)?.label : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <article className="group flex flex-col">
      <Link href={href} className="relative block aspect-[64/85] overflow-hidden bg-stone shadow-[0_24px_48px_-36px_rgb(26_24_23/0.5)]">
        <ProductImage
          src={product.image}
          alt={product.title}
          fill
          priority={priority}
          sizes="(min-width: 1280px) 24vw, (min-width: 768px) 33vw, 100vw"
          className="object-contain transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
        />
      </Link>
      <div className="flex flex-1 flex-col pt-5">
        <p className="font-display text-[9px] uppercase tracking-[0.3em] text-cognac">{where}</p>
        <h3 className="mt-2 font-serif text-2xl leading-tight">
          <Link href={href} className="transition-colors hover:text-cognac">{product.title}</Link>
        </h3>
        <p className="mt-1 font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Ref. {product.reference}</p>
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-taupe">{product.summary}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <Link href={`/b2b/quote?product=${product.reference}`} className={quoteBtn}>Request a quote</Link>
          <WhatsAppButton
            className={waBtn}
            message={{ title: product.title, reference: product.reference, url: publicUrl(href) }}
          />
        </div>
      </div>
    </article>
  );
}
