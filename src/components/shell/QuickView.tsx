"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Overlay from "@/components/ui/Overlay";
import ProductImage from "@/components/ui/ProductImage";
import { Eyebrow, Price, Stars } from "@/components/ui/atoms";
import VariantPicker from "@/components/product/VariantPicker";
import { useCatalog } from "@/components/shell/CatalogProvider";
import { ui, useUI } from "@/lib/client/ui";
import { categoryLabel } from "@/lib/format";

export default function QuickView() {
  const slug = useUI((s) => s.quickView);
  const { bySlug } = useCatalog();
  const product = slug ? bySlug.get(slug) : undefined;

  return (
    <Overlay open={!!product} onClose={ui.closeQuickView} label={product ? `Quick view: ${product.name}` : "Quick view"}>
      {product && (
        <div className="grid md:grid-cols-2">
          <div className="relative aspect-[4/5] bg-espresso/30 md:aspect-auto md:min-h-[620px]">
            <ProductImage
              src={product.images[0] ?? ""}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 40vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="flex flex-col gap-8 p-6 sm:p-10">
            <div>
              <Eyebrow>{categoryLabel(product.category)}</Eyebrow>
              <h2 className="mt-4 font-serif text-4xl leading-none sm:text-5xl">{product.name}</h2>
              <div className="mt-4 flex items-center gap-4">
                <Price price={product.price} compareAt={product.compareAt} className="font-display text-sm tracking-[0.1em]" />
                {product.rating !== null && <Stars rating={product.rating} />}
              </div>
              <p className="mt-5 line-clamp-3 text-sm leading-relaxed text-bone/60">{product.description}</p>
            </div>
            <VariantPicker product={product} onAdded={ui.closeQuickView} />
            <Link
              href={`/product/${product.slug}`}
              onClick={ui.closeQuickView}
              className="inline-flex items-center gap-2 self-start font-display text-[10px] uppercase tracking-[0.3em] text-bone/60 underline decoration-gold/40 underline-offset-8 hover:text-gold"
            >
              Full details <ArrowUpRight className="size-3.5" strokeWidth={1.25} />
            </Link>
          </div>
        </div>
      )}
    </Overlay>
  );
}
