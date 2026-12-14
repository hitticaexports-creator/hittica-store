import { ArrowUpRight } from "lucide-react";
import Stitch from "@/components/partners/Stitch";
import { FOUNDERS_URL } from "@/lib/partners/site";

/**
 * Editorial invitation above the retail footer. Disabled unless NEXT_PUBLIC_FOUNDERS_STRIP=1, because
 * the link must only go live once hittica.store/founders serves Hittica Partners (not the old retail site).
 * Pure CSS motion; stills under prefers-reduced-motion.
 */
export default function FoundersStrip() {
  if (process.env.NEXT_PUBLIC_FOUNDERS_STRIP !== "1") return null;
  return (
    <section aria-label="Hittica Founders" className="border-t border-hairline bg-stone">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-10 md:py-12">
        <div>
          <p className="font-serif text-[clamp(1.9rem,4vw,3rem)] font-light leading-tight">
            Build a leather brand <em className="text-cognac">of your own.</em>
          </p>
          <Stitch className="mt-3 h-3 w-48 text-brass" />
        </div>
        <a
          href={FOUNDERS_URL}
          className="group inline-flex items-center justify-center gap-3 self-start bg-ink px-7 py-4 font-display text-[10px] uppercase tracking-[0.3em] text-canvas transition-colors duration-500 hover:bg-cognac md:self-auto"
        >
          Become a Founder
          <ArrowUpRight size={14} className="transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </a>
      </div>
    </section>
  );
}
