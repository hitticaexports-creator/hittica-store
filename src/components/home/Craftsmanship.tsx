"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { LeatherGrain } from "@/components/ui/atoms";

const STEPS = [
  {
    n: "01",
    title: "Selection",
    body: "We buy whole hides from three family tanneries and reject roughly one in four. Only the dense shoulder and back become Hittica.",
  },
  {
    n: "02",
    title: "Cutting",
    body: "Every panel is clicked by hand along the grain, so straps stay straight and bags hold their shape for decades.",
  },
  {
    n: "03",
    title: "Saddle stitching",
    body: "Two needles, one waxed linen thread. If a stitch ever breaks, the seam still holds — unlike a machine lockstitch.",
  },
  {
    n: "04",
    title: "Burnishing",
    body: "Edges are sanded, dyed and rubbed with beeswax over three passes until they shine like polished wood.",
  },
];

export default function Craftsmanship() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });

  const yBack = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-12%", "12%"]);
  const yMid = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["18%", "-18%"]);
  const yWord = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["30%", "-30%"]);
  const rotate = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-8, 8]);

  return (
    <section
      id="craft"
      ref={ref}
      aria-labelledby="craft-title"
      className="relative overflow-hidden border-t border-hairline bg-stone/60 py-28 md:py-44"
    >
      {/* Parallax layers */}
      <motion.div aria-hidden style={{ y: yBack }} className="absolute inset-[-15%] -z-10 opacity-[0.16] mix-blend-multiply">
        <LeatherGrain id="craft-grain" tone="#B89352" className="h-full w-full" />
      </motion.div>
      <motion.p
        aria-hidden
        style={{ y: yWord }}
        className="pointer-events-none absolute -right-[4vw] top-10 -z-10 select-none font-serif text-[28vw] font-light italic leading-none text-ink/[0.035]"
      >
        Atelier
      </motion.p>

      <div className="mx-auto grid max-w-[1500px] gap-16 px-5 md:px-10 lg:grid-cols-[1fr_1.1fr] lg:gap-24">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Craftsmanship</p>
          <h2 id="craft-title" className="mt-6 font-serif text-[clamp(2.75rem,6.5vw,6rem)] font-light leading-[0.9]">
            Slow hands. <br />
            <em className="text-cognac">Long lives.</em>
          </h2>
          <p className="mt-8 max-w-md text-base leading-relaxed text-taupe">
            Each Hittica piece passes through one artisan&apos;s hands, from the first cut to the final coat of wax.
            That is why we can promise a lifetime warranty on every stitch.
          </p>

          {/* Stitched medallion */}
          <motion.div style={{ y: yMid, rotate }} aria-hidden className="relative mt-14 hidden size-56 lg:block">
            <div className="absolute inset-0 overflow-hidden rounded-full bg-cognac shadow-float">
              <LeatherGrain id="craft-medallion" tone="#C98A4E" className="h-full w-full opacity-70 mix-blend-multiply" />
            </div>
            <div className="absolute inset-3 rounded-full border border-dashed border-canvas/60" />
            <div className="absolute inset-0 grid place-items-center text-center">
              <span className="font-serif text-5xl italic text-canvas">H</span>
            </div>
            <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full animate-[spin_40s_linear_infinite]">
              <defs>
                <path id="circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
              </defs>
              <text className="fill-canvas font-display text-[9px] uppercase tracking-[0.35em]">
                <textPath href="#circle">Lifetime warranty · Hand finished · Hittica ·</textPath>
              </text>
            </svg>
          </motion.div>
        </div>

        <ol className="space-y-px">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.n}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: i * 0.05 }}
              className="group grid grid-cols-[auto_1fr] gap-8 border-t border-hairline py-12 md:gap-14"
            >
              <span className="font-serif text-5xl font-light italic leading-none text-cognac/80 md:text-7xl">{s.n}</span>
              <div>
                <h3 className="font-serif text-3xl md:text-4xl">{s.title}</h3>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-taupe md:text-base">{s.body}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
