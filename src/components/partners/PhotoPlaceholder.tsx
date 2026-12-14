import { LeatherGrain } from "@/components/ui/atoms";

/**
 * Editorial photo slot. Hittica has no approved lifestyle photography for the partner site yet,
 * so every slot is marked as a placeholder rather than dressed up as a real image.
 */
export default function PhotoPlaceholder({
  label,
  className = "",
  tone = "#9A5B25",
  id,
}: {
  label: string;
  className?: string;
  tone?: string;
  id: string;
}) {
  return (
    <figure className={`relative isolate overflow-hidden bg-stone ${className}`}>
      <LeatherGrain id={`pg-${id}`} tone={tone} className="absolute inset-0 -z-10 opacity-[0.38] mix-blend-multiply" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-br from-canvas/10 via-transparent to-ink/20" />
      <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-cream/90 px-4 py-3 font-display text-[9px] uppercase tracking-[0.28em] text-taupe">
        <span>{label}</span>
        <span className="text-cognac">Photo placeholder</span>
      </figcaption>
    </figure>
  );
}
