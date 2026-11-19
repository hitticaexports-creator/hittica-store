import { Star } from "lucide-react";
import { COLOR_SWATCH } from "@/lib/categories";
import { formatPrice } from "@/lib/format";

export function Price({
  price,
  compareAt,
  className = "",
}: {
  price: number;
  compareAt?: number | null;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-baseline gap-2 tabular-nums ${className}`}>
      <span>{formatPrice(price)}</span>
      {compareAt && compareAt > price ? (
        <s className="text-[0.85em] text-bone/35">{formatPrice(compareAt)}</s>
      ) : null}
    </span>
  );
}

export function Stars({ rating, size = 12 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          width={size}
          height={size}
          strokeWidth={1}
          className={i <= Math.round(rating) ? "fill-gold text-gold" : "text-bone/25"}
        />
      ))}
    </span>
  );
}

export function Swatch({
  color,
  size = 12,
  selected = false,
}: {
  color: string;
  size?: number;
  selected?: boolean;
}) {
  return (
    <span
      title={color}
      className={`inline-block rounded-full ring-offset-2 ring-offset-obsidian ${
        selected ? "ring-1 ring-gold" : "ring-1 ring-bone/20"
      }`}
      style={{ width: size, height: size, background: COLOR_SWATCH[color] ?? "#777" }}
    />
  );
}

/** Uppercase micro-label used across the editorial UI. */
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`font-display text-[11px] uppercase tracking-[0.38em] text-gold ${className}`}>
      {children}
    </p>
  );
}

/** Procedural leather grain (pure SVG lighting filter) — no image assets. */
export function LeatherGrain({
  className = "",
  tone = "#9A5B25",
  id = "leather",
}: {
  className?: string;
  tone?: string;
  id?: string;
}) {
  return (
    <svg aria-hidden className={className} width="100%" height="100%" preserveAspectRatio="none">
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7" result="noise" />
        <feDiffuseLighting in="noise" lightingColor={tone} surfaceScale="1.6" result="lit">
          <feDistantLight azimuth="235" elevation="52" />
        </feDiffuseLighting>
        <feComposite in="lit" in2="SourceGraphic" operator="in" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
}

export const btnPrimary =
  "inline-flex items-center justify-center gap-3 bg-bone px-7 py-4 font-display text-[11px] uppercase tracking-[0.3em] text-obsidian transition-colors duration-500 hover:bg-gold disabled:cursor-not-allowed disabled:bg-bone/20 disabled:text-bone/40";

export const btnGhost =
  "inline-flex items-center justify-center gap-3 border border-bone/20 px-7 py-4 font-display text-[11px] uppercase tracking-[0.3em] text-bone transition-colors duration-500 hover:border-gold hover:text-gold disabled:opacity-40";

export const inputBase =
  "w-full border-0 border-b border-bone/20 bg-transparent px-0 py-3 font-sans text-sm text-bone placeholder:text-bone/30 transition-colors focus:border-gold focus:outline-none focus:ring-0";
