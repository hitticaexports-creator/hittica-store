"use client";

import { createStore } from "./createStore";

interface WishlistState {
  slugs: string[];
}

export const wishlistStore = createStore<WishlistState>({ slugs: [] }, "hittica.wishlist.v1");

export const useWishlist = wishlistStore.useStore;

export const wishlist = {
  toggle(slug: string) {
    wishlistStore.set((s) => ({
      slugs: s.slugs.includes(slug) ? s.slugs.filter((x) => x !== slug) : [slug, ...s.slugs],
    }));
  },
  remove(slug: string) {
    wishlistStore.set((s) => ({ slugs: s.slugs.filter((x) => x !== slug) }));
  },
};
