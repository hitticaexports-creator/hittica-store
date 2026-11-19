"use client";

import Link from "next/link";
import ProductCard from "@/components/product/ProductCard";
import { useCatalog } from "@/components/shell/CatalogProvider";
import { btnPrimary } from "@/components/ui/atoms";
import { useWishlist } from "@/lib/client/wishlist";

export default function WishlistGrid() {
  const slugs = useWishlist((s) => s.slugs);
  const { bySlug } = useCatalog();
  const items = slugs.map((s) => bySlug.get(s)).filter((p) => p !== undefined);

  if (!items.length) {
    return (
      <div className="mt-12 flex flex-col items-start gap-6">
        <p className="font-serif text-3xl italic text-bone/60">Nothing saved yet.</p>
        <p className="max-w-md text-sm text-bone/45">
          Tap the heart on any piece to keep it here. Your wishlist is saved on this device.
        </p>
        <Link href="/shop" className={btnPrimary}>
          Browse the collection
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6">
      {items.map((p, i) => (
        <ProductCard key={p.id} product={p} index={i} />
      ))}
    </div>
  );
}
