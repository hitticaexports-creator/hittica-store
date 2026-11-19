/** Format whole-cent amounts, e.g. 18500 → "$185". Safe on server and client. */
export function formatPrice(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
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
