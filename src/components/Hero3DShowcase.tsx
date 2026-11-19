"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type Variants,
} from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useSyncExternalStore, type PointerEvent } from "react";
import { categoryLabel } from "@/lib/format";
import { useMoney } from "@/lib/client/currency";

/* Three.js only runs in the browser; keep it out of the server bundle. */
const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

export interface HeroProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  color: string | null;
  price: number;
  image: string;
}

/* ───────────────────────── helpers ───────────────────────── */

function useMediaQuery(query: string, serverFallback = false) {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => serverFallback,
  );
}

const EASE = [0.22, 1, 0.36, 1] as const;

const reveal: Variants = {
  hidden: { opacity: 0, y: 28, filter: "blur(10px)" },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 1.1, ease: EASE, delay: 0.15 + i * 0.12 },
  }),
};

/* ───────────────────────── tilt card ───────────────────────── */

const MAX_TILT = 14; // degrees

function TiltCard({
  product,
  index,
  className = "",
}: {
  product: HeroProduct;
  index: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const { format: formatPrice } = useMoney();

  // Pointer position within the card, 0..1
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);

  const spring = { stiffness: 160, damping: 18, mass: 0.6 };
  const rotateY = useSpring(useTransform(px, [0, 1], [-MAX_TILT, MAX_TILT]), spring);
  const rotateX = useSpring(useTransform(py, [0, 1], [MAX_TILT, -MAX_TILT]), spring);

  // Specular sheen follows the pointer; a gold band sweeps with the tilt angle.
  const sheenX = useTransform(px, [0, 1], [0, 100]);
  const sheenY = useTransform(py, [0, 1], [0, 100]);
  const sheen = useMotionTemplate`radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(255,253,248,0.55) 0%, rgba(255,253,248,0.12) 24%, transparent 50%)`;
  const bandAngle = useTransform(px, [0, 1], [100, 160]);
  const bandPos = useTransform(px, [0, 1], [-30, 130]);
  const bandStart = useTransform(bandPos, (v) => v - 22);
  const bandEnd = useTransform(bandPos, (v) => v + 22);
  const band = useMotionTemplate`linear-gradient(${bandAngle}deg, transparent ${bandStart}%, rgba(184,147,82,0.22) ${bandPos}%, transparent ${bandEnd}%)`;

  const glareOpacity = useSpring(0, { stiffness: 120, damping: 20 });
  const shadowX = useTransform(rotateY, (v) => -v * 1.6);
  const shadowScale = useTransform(rotateX, (v) => 1 - Math.abs(v) / 90);

  function onMove(e: PointerEvent<HTMLAnchorElement>) {
    if (reduce || e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  }
  function onEnter() {
    if (!reduce) glareOpacity.set(1);
  }
  function onLeave() {
    px.set(0.5);
    py.set(0.5);
    glareOpacity.set(0);
  }

  const isSvg = product.image.endsWith(".svg");

  return (
    <motion.div
      variants={reveal}
      custom={index + 3}
      className={`[perspective:1100px] ${className}`}
    >
      <Link
        href={`/product/${product.slug}`}
        data-cursor="view"
        onPointerMove={onMove}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
        className="group block rounded-[2px] outline-none focus-visible:ring-1 focus-visible:ring-cognac focus-visible:ring-offset-4 focus-visible:ring-offset-canvas"
        aria-label={`${product.name}, ${formatPrice(product.price)}`}
      >
        <motion.article
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
          className="relative w-full border border-hairline bg-cream shadow-studio"
        >
          {/* Studio backdrop + product */}
          <div className="relative aspect-[4/5] overflow-hidden bg-stone">
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(min-width: 1280px) 20vw, (min-width: 768px) 30vw, 72vw"
              unoptimized={isSvg}
              priority={index < 2} // card 1 is the LCP on desktop, card 0 on phones
              className="object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
            />
            {/* Soft studio floor shadow */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_14%_at_50%_94%,rgb(26_24_23/0.18),transparent)]" />

            {/* Specular layers */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 mix-blend-soft-light"
              style={{ backgroundImage: sheen, opacity: glareOpacity }}
            />
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 mix-blend-multiply"
              style={{ backgroundImage: band, opacity: glareOpacity }}
            />

            <span
              aria-hidden
              className="absolute right-4 top-4 grid size-9 place-items-center rounded-full border border-ink/15 bg-cream/80 text-ink/70 backdrop-blur transition-colors duration-500 group-hover:border-cognac group-hover:text-cognac"
              style={{ transform: "translateZ(40px)" }}
            >
              <ArrowUpRight className="size-4" strokeWidth={1.25} />
            </span>

            {/* Index numeral — editorial detail */}
            <span
              aria-hidden
              className="absolute left-4 top-3 font-serif text-sm italic text-taupe"
              style={{ transform: "translateZ(30px)" }}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>

          {/* Caption floats above the card plane */}
          <div
            className="flex items-end justify-between gap-3 border-t border-hairline px-5 py-4"
            style={{ transform: "translateZ(36px)" }}
          >
            <div className="min-w-0">
              <p className="truncate font-display text-[10px] uppercase tracking-[0.32em] text-cognac">
                {categoryLabel(product.category)}
              </p>
              <h3 className="mt-1.5 line-clamp-2 font-serif text-[clamp(1.2rem,1.55vw,1.5rem)] leading-[1.02] text-ink">
                {product.name}
              </h3>
            </div>
            <p className="shrink-0 font-display text-xs tabular-nums tracking-[0.15em] text-ink/80">
              {formatPrice(product.price)}
            </p>
          </div>
        </motion.article>

        {/* Ground shadow that drifts against the tilt, like a lit gallery plinth */}
        <motion.div
          aria-hidden
          style={{ x: shadowX, scaleX: shadowScale }}
          className="pointer-events-none mx-auto mt-4 h-6 w-4/5 rounded-[100%] bg-ink/25 blur-xl"
        />
      </Link>
    </motion.div>
  );
}

/* ───────────────────────── hero ───────────────────────── */

/* Fanned desktop layout: centre card forward, flanks set back and offset. */
const DESKTOP_POSITION = [
  "md:translate-y-8 xl:translate-y-14 xl:-rotate-[4deg]",
  "md:z-10 xl:-translate-y-4",
  "md:translate-y-12 xl:translate-y-24 xl:rotate-[3deg]",
];

export default function Hero3DShowcase({ products }: { products: HeroProduct[] }) {
  const reduce = useReducedMotion();
  const isSmall = useMediaQuery("(max-width: 767px)");
  const cards = products.slice(0, 3);

  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[100svh] w-full flex-col overflow-hidden bg-canvas"
    >
      {/* Gallery backdrop: skylight bloom + warm floor bounce */}
      <div
        aria-hidden
        className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_60%_55%_at_72%_42%,rgba(255,253,248,0.95),transparent_70%),radial-gradient(ellipse_70%_45%_at_70%_100%,rgba(184,147,82,0.16),transparent_70%),linear-gradient(180deg,#f7f5f0_0%,#efebe4_100%)]"
      />

      {/* WebGL layer */}
      <div aria-hidden className="absolute inset-0 -z-10">
        {!reduce && <HeroScene particleCount={isSmall ? 420 : 900} />}
      </div>

      {/* Film grain */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.05] mix-blend-multiply"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
        }}
      />

      <motion.div
        initial="hidden"
        animate="show"
        className="mx-auto grid w-full max-w-[1500px] flex-1 grid-cols-1 items-center gap-14 px-5 pb-16 pt-28 md:px-10 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-10 lg:pb-24"
      >
        {/* ── Editorial copy ── */}
        <div className="relative">
          <motion.p
            variants={reveal}
            custom={0}
            className="flex items-center gap-4 font-display text-[11px] uppercase tracking-[0.4em] text-cognac"
          >
            <span className="h-px w-10 bg-brass/60" />
            Atelier — Collection Nº 01
          </motion.p>

          <motion.h1
            id="hero-title"
            variants={reveal}
            custom={1}
            className="mt-8 font-serif text-[clamp(4.5rem,13vw,11rem)] font-light italic leading-[0.82] tracking-[-0.02em] text-ink"
          >
            Hittica
          </motion.h1>

          <motion.p
            variants={reveal}
            custom={2}
            className="mt-8 max-w-md font-serif text-[clamp(1.35rem,2.2vw,1.9rem)] leading-snug text-ink/80"
          >
            Western leather, quietly made. Burnished by hand,
            <span className="text-cognac"> built to outlast the trend.</span>
          </motion.p>

          <motion.div
            variants={reveal}
            custom={3}
            className="mt-12 flex flex-wrap items-center gap-x-10 gap-y-5"
          >
            <Link
              href="/shop"
              className="group relative inline-flex items-center gap-3 font-display text-xs uppercase tracking-[0.3em] text-ink"
            >
              Enter the collection
              <ArrowUpRight
                className="size-4 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={1.25}
              />
              <span className="absolute -bottom-2 left-0 h-px w-full origin-left scale-x-100 bg-brass/70 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-0" />
            </Link>
            <p className="font-display text-[11px] uppercase tracking-[0.3em] text-taupe">
              Belts · Wallets · Bags · Jackets · Shoes · Sandals
            </p>
          </motion.div>
        </div>

        {/* ── Tilt cards ── */}
        {cards.length > 0 && (
          <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 xl:gap-8">
            {cards.map((p, i) => (
              <TiltCard
                key={p.id}
                product={p}
                index={i}
                className={`w-[72vw] shrink-0 snap-center sm:w-[46vw] md:w-auto ${DESKTOP_POSITION[i] ?? ""}`}
              />
            ))}
          </div>
        )}
      </motion.div>

      {/* Bottom rail */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.4, duration: 1.2 }}
        className="mx-auto flex w-full max-w-[1500px] items-center justify-between gap-6 border-t border-hairline px-5 py-5 font-display text-[10px] uppercase tracking-[0.25em] sm:tracking-[0.35em] text-taupe md:px-10"
      >
        <span className="min-w-0 truncate">Full-grain · Vegetable-tanned</span>
        <span className="hidden sm:inline">Scroll</span>
        <span>Est. 2026</span>
      </motion.div>
    </section>
  );
}
