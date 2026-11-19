import { formatMoney } from "@/lib/currency";

/**
 * Format minor units already in `currency`, e.g. 18500 → "$185".
 * For catalog (USD) prices shown to shoppers, use `useMoney()` / `<Price>` so
 * they follow the selected currency.
 */
export function formatPrice(cents: number, currency = "USD"): string {
  return formatMoney(cents, currency);
}

const CATEGORY_LABEL: Record<string, string> = {
  BELTS: "Belts",
  WALLETS: "Wallets",
  BAGS: "Bags",
  JACKETS: "Jackets",
  SHOES: "Shoes",
  SANDALS: "Sandals",
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? category;
}
