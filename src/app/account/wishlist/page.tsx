import type { Metadata } from "next";
import WishlistGrid from "@/components/account/WishlistGrid";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <>
      <h1 className="font-serif text-[clamp(2.75rem,6vw,5rem)] font-light leading-none">
        Your <em className="text-cognac">wishlist</em>
      </h1>
      <WishlistGrid />
    </>
  );
}
