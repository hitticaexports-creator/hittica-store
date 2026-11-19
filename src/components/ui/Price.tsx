"use client";

import { useMoney } from "@/lib/client/currency";

/** A USD-cent price shown in the visitor's currency, with optional compare-at. */
export function Price({
  price,
  compareAt,
  className = "",
}: {
  price: number;
  compareAt?: number | null;
  className?: string;
}) {
  const { format } = useMoney();
  return (
    <span className={`inline-flex items-baseline gap-2 tabular-nums ${className}`}>
      <span>{format(price)}</span>
      {compareAt && compareAt > price ? <s className="text-[0.85em] text-taupe/70">{format(compareAt)}</s> : null}
    </span>
  );
}

/** Inline converted amount (USD cents in). */
export function Money({ usd, className }: { usd: number; className?: string }) {
  const { format } = useMoney();
  return <span className={className}>{format(usd)}</span>;
}
