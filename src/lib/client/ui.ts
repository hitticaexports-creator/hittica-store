"use client";

import { createStore } from "./createStore";

interface UIState {
  cartOpen: boolean;
  searchOpen: boolean;
  /** slug of the product shown in the Quick-View modal */
  quickView: string | null;
}

export const uiStore = createStore<UIState>({
  cartOpen: false,
  searchOpen: false,
  quickView: null,
});

export const useUI = uiStore.useStore;

export const ui = {
  openCart: () => uiStore.set((s) => ({ ...s, cartOpen: true, searchOpen: false, quickView: null })),
  closeCart: () => uiStore.set((s) => ({ ...s, cartOpen: false })),
  openSearch: () => uiStore.set((s) => ({ ...s, searchOpen: true, cartOpen: false })),
  closeSearch: () => uiStore.set((s) => ({ ...s, searchOpen: false })),
  openQuickView: (slug: string) => uiStore.set((s) => ({ ...s, quickView: slug })),
  closeQuickView: () => uiStore.set((s) => ({ ...s, quickView: null })),
};
