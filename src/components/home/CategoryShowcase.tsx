"use client";

import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import ProductImage from "@/components/ui/ProductImage";
import { CATEGORIES } from "@/lib/categories";
import type { CategorySummary } from "@/lib/types";

/**
 * Sticky horizontal scroll: vertical scrolling drives the track sideways.
 * Section height = track overflow + one viewport, so the pin lasts exactly
 * as long as the horizontal travel. Falls back to a swipe row on touch /
 * reduced motion.
 */
export default function CategoryShowcase({ categories }: { categories: CategorySummary[] }) {
  const reduce = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [travel, setTravel] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (!track.current) return;
      setTravel(Math.max(0, track.current.scrollWidth - window.innerWidth));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (track.current) ro.observe(track.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -travel]);
  const progress = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const pinned = !reduce;

  return (
    <section
      ref={section}
      aria-labelledby="categories-title"
      className="relative"
      style={pinned ? { height: `calc(100svh + ${travel}px)` } : undefined}
    >
      <div className={pinned ? "sticky top-0 flex h-[100svh] flex-col justify-center overflow-hidden" : "py-24"}>
        <div className="mx-auto mb-10 flex w-full max-w-[1500px] items-end justify-between gap-6 px-5 md:px-10">
          <div>
            <p className="font-display text-[11px] uppercase tracking-[0.4em] text-gold">The houses</p>
            <h2 id="categories-title" className="mt-4 font-serif text-[clamp(2.5rem,6vw,5.5rem)] font-light leading-[0.9]">
              Six disciplines, <em className="text-cognac">one hide.</em>
            </h2>
          </div>
          {pinned && <Progress value={progress} />}
        </div>

        <motion.div
          ref={track}
          style={pinned ? { x } : undefined}
          className={`flex w-max gap-5 px-5 md:gap-8 md:px-10 ${
            pinned ? "" : "max-w-full snap-x snap-mandatory overflow-x-auto"
          }`}
        >
          {categories.map((c, i) => {
            const meta = CATEGORIES.find((m) => m.key === c.key);
            return (
              <Link
                key={c.key}
                href={`/shop/${c.slug}`}
                data-cursor="view"
                data-cursor-label="Enter"
                className="group relative block h-[62svh] w-[78vw] shrink-0 snap-center overflow-hidden bg-espresso/40 sm:w-[52vw] lg:w-[34vw] xl:w-[30vw]"
              >
                <ProductImage
                  src={c.image}
                  alt=""
                  fill
                  sizes="(min-width: 1280px) 30vw, (min-width: 1024px) 34vw, 78vw"
                  className="object-cover opacity-80 transition-[transform,opacity] duration-[1.6s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:opacity-100"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/30 to-obsidian/10" />
                <span className="absolute left-6 top-6 font-serif text-sm italic text-bone/60">
                  {String(i + 1).padStart(2, "0")} / {String(categories.length).padStart(2, "0")}
                </span>
                <span className="absolute right-6 top-6 grid size-11 place-items-center rounded-full border border-bone/20 text-bone/70 transition-all duration-500 group-hover:rotate-45 group-hover:border-gold group-hover:text-gold">
                  <ArrowUpRight className="size-4" strokeWidth={1.25} />
                </span>
                <span className="absolute inset-x-6 bottom-6 block">
                  <span className="block font-serif text-[clamp(2.5rem,4.6vw,4.5rem)] font-light leading-[0.9] text-bone">
                    {c.label}
                  </span>
                  <span className="mt-4 flex items-end justify-between gap-6">
                    <span className="max-w-[22ch] text-sm leading-snug text-bone/60">{meta?.blurb}</span>
                    <span className="shrink-0 font-display text-[10px] uppercase tracking-[0.3em] text-gold">
                      {c.count} pieces
                    </span>
                  </span>
                </span>
              </Link>
            );
          })}
          <Link
            href="/shop"
            className="group flex h-[62svh] w-[60vw] shrink-0 snap-center flex-col items-start justify-end border border-bone/10 p-8 sm:w-[36vw] lg:w-[22vw]"
          >
            <span className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/50">Everything</span>
            <span className="mt-3 font-serif text-5xl italic leading-none text-bone transition-colors group-hover:text-gold">
              Shop all
            </span>
            <ArrowUpRight className="mt-6 size-6 text-gold transition-transform duration-500 group-hover:translate-x-1 group-hover:-translate-y-1" strokeWidth={1} />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

function Progress({ value }: { value: MotionValue<number> }) {
  return (
    <div aria-hidden className="hidden h-px w-40 bg-bone/15 md:block">
      <motion.div className="h-px origin-left bg-gold" style={{ scaleX: value }} />
    </div>
  );
}
