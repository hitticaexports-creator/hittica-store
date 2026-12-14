import Image from "next/image";
import { LeatherGrain } from "@/components/ui/atoms";
import type { PartnerPhoto } from "@/lib/partners/photos";

/**
 * Editorial photo slot. Renders the real photo when the registry has one (with its credit and an
 * "editorial example" tag so it is never mistaken for a Hittica product); otherwise a finished-looking,
 * clearly marked placeholder: warm leather panel, stitched border, a soft sheen that drifts slowly
 * (CSS; still under prefers-reduced-motion).
 */
export default function PhotoPlaceholder({ photo, tone = "#9A5B25", className = "", priority = false }: { photo: PartnerPhoto; tone?: string; className?: string; priority?: boolean }) {
  const real = photo.src;
  return (
    <figure className={`group relative isolate overflow-hidden bg-stone ${className}`}>
      {real ? (
        <Image src={real} alt={photo.alt} fill priority={priority} sizes="(min-width:1024px) 30vw, 60vw" style={{ objectPosition: photo.focus }} className="object-cover transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] motion-reduce:transition-none" />
      ) : (
        <>
          <div aria-hidden className="absolute inset-0 -z-20" style={{ background: `radial-gradient(120% 90% at 25% 15%, ${tone}33, transparent 60%), linear-gradient(160deg, #EAE6DF 10%, ${tone}55 100%)` }} />
          <LeatherGrain id={`pg-${photo.id}`} tone={tone} className="absolute inset-0 -z-10 opacity-[0.3] mix-blend-multiply" />
          <div aria-hidden className="partner-sheen absolute inset-0 -z-10" />
          <div aria-hidden className="absolute inset-3 border border-dashed border-brass/70" />
          <svg aria-hidden viewBox="0 0 100 100" className="absolute left-1/2 top-[44%] w-1/4 -translate-x-1/2 -translate-y-1/2 text-canvas/70" fill="none" stroke="currentColor" strokeWidth="1.2">
            <rect x="18" y="26" width="64" height="48" rx="4" />
            <rect x="34" y="40" width="32" height="20" rx="2" />
            <path d="M34 50h-16M66 50h16" strokeDasharray="3 3" />
          </svg>
        </>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-cream/92 px-4 py-3 font-display text-[9px] uppercase tracking-[0.26em] text-taupe">
        <span>{photo.label}</span>
        <span className="text-cognac">
          {real ? (
            <>Editorial example · not a Hittica product{photo.credit ? <> · {photo.credit}</> : null}{photo.source ? <> / {photo.sourceUrl ? <a href={photo.sourceUrl} rel="noopener noreferrer" className="underline underline-offset-2">{photo.source}</a> : photo.source}</> : null}</>
          ) : (
            "Photo placeholder"
          )}
        </span>
      </figcaption>
    </figure>
  );
}
