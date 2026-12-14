"use client";

import { createStore } from "@/lib/client/createStore";
import { RFQ_MAX_LINES } from "@/lib/partners/journey";

export interface RfqLine {
  reference: string;
  title: string;
  category: string;
  quantity: string;
}

/** The quote request being assembled, kept on this device only. Not a cart: no prices, no checkout. */
const store = createStore<{ lines: RfqLine[] }>({ lines: [] }, "hittica.partners.rfq.v1");

export const useRfqLines = () => store.useStore((s) => s.lines);

export const rfq = {
  add(line: Omit<RfqLine, "quantity">) {
    store.set((s) =>
      s.lines.some((l) => l.reference === line.reference) || s.lines.length >= RFQ_MAX_LINES
        ? s
        : { lines: [...s.lines, { ...line, quantity: "" }] },
    );
  },
  remove: (reference: string) => store.set((s) => ({ lines: s.lines.filter((l) => l.reference !== reference) })),
  setQuantity: (reference: string, quantity: string) =>
    store.set((s) => ({ lines: s.lines.map((l) => (l.reference === reference ? { ...l, quantity: quantity.replace(/[^\d]/g, "").slice(0, 7) } : l)) })),
  clear: () => store.set({ lines: [] }),
};
