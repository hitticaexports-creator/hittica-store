import PLink from "@/components/partners/PLink";
import AddToRfq from "@/components/partners/AddToRfq";
import ProductImage from "@/components/ui/ProductImage";
import { b2bCategory, b2bSubcategory, type B2BListing } from "@/lib/b2b/taxonomy";

export default function TradeListing({ product, priority = false }: { product: B2BListing; priority?: boolean }) {
  const sub = product.subcategory ? b2bSubcategory(product.category, product.subcategory)?.label : null;
  return (
    <article className="group flex flex-col">
      <PLink href={`/trade/product/${product.slug}`} className="relative block aspect-[64/85] overflow-hidden bg-stone shadow-studio">
        <ProductImage src={product.image} alt={product.title} fill priority={priority} sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw"
          className="object-contain transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] motion-reduce:transition-none" />
      </PLink>
      <div className="flex flex-1 flex-col pt-5">
        <p className="font-display text-[9px] uppercase tracking-[0.3em] text-cognac">{sub ?? b2bCategory(product.category)?.label}</p>
        <h3 className="mt-2 font-serif text-2xl leading-tight"><PLink href={`/trade/product/${product.slug}`} className="transition-colors hover:text-cognac">{product.title}</PLink></h3>
        <p className="mt-1 font-display text-[9px] uppercase tracking-[0.26em] text-taupe">Ref. {product.reference}</p>
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-taupe">{product.summary}</p>
        <div className="mt-auto pt-5"><AddToRfq compact reference={product.reference} title={product.title} category={product.category} /></div>
      </div>
    </article>
  );
}
