import { ArrowUpRight } from "lucide-react";
import PhotoPlaceholder from "@/components/partners/PhotoPlaceholder";
import PLink from "@/components/partners/PLink";
import Reveal from "@/components/partners/Reveal";
import Stitch from "@/components/partners/Stitch";
import { btnInk, btnLine, eyebrow, wrap } from "@/components/partners/styles";
import { PHOTOS } from "@/lib/partners/photos";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta(
  "/",
  "Hittica Partners — Founders Studio & B2B Trade",
  "Launch a leather brand with Hittica, or source wholesale leather, equestrian and pet products through B2B Trade.",
);

const ROUTES = [
  {
    href: "/founders",
    kicker: "Founders Studio",
    title: "Build a leather brand of your own.",
    body: "Start from Hittica's catalog or develop custom designs. We handle product, packaging and a launch website; you build the brand.",
    cta: "See the programme",
  },
  {
    href: "/trade",
    kicker: "B2B Trade",
    title: "Source leather goods by the line.",
    body: "Browse equestrian and pet products and send one multi-product quote request. Pricing, minimums and timing come back in your quote.",
    cta: "Browse trade categories",
  },
] as const;

export default function PartnersHome() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-hairline">
        <div className={`${wrap} grid gap-12 pb-16 pt-14 md:pb-24 md:pt-24 lg:grid-cols-[1.15fr_1fr] lg:items-end`}>
          <div>
            <p className={`${eyebrow} partner-rise`}>Hittica Partners</p>
            <h1 className="partner-rise mt-6 font-serif text-[clamp(3rem,8.6vw,7.5rem)] font-light leading-[0.92] tracking-[-0.02em] [animation-delay:120ms]">
              Leather, made for the <em className="text-cognac">brands that carry it.</em>
            </h1>
            <Stitch className="mt-8 h-4 w-full max-w-md text-brass" />
            <p className="partner-rise mt-8 max-w-xl text-base leading-relaxed text-taupe [animation-delay:260ms]">
              Two ways to work with the Hittica atelier: launch a brand of your own through Founders Studio, or source wholesale and private-label leather through B2B Trade.
            </p>
            <div className="partner-rise mt-10 flex flex-wrap gap-3 [animation-delay:380ms]">
              <PLink href="/apply" className={btnInk}>Apply as a founder</PLink>
              <PLink href="/trade/rfq" className={btnLine}>Request a trade quote</PLink>
            </div>
          </div>
          <div className="partner-rise grid grid-cols-[1.2fr_1fr] gap-3 [animation-delay:200ms]">
            <PhotoPlaceholder photo={PHOTOS.heroWorkshop} priority className="row-span-2 aspect-[3/4.4]" />
            <PhotoPlaceholder photo={PHOTOS.heroBelt} tone="#6B3F1D" className="aspect-[1/1]" />
            <PhotoPlaceholder photo={PHOTOS.heroSaddlery} tone="#B89352" className="aspect-[1/1.1]" />
          </div>
        </div>
      </section>

      <section aria-label="Choose your route" className={`${wrap} grid gap-px py-20 md:grid-cols-2 md:py-28`}>
        {ROUTES.map((r, i) => (
          <Reveal key={r.href} delay={i * 0.12}>
            <PLink
              href={r.href}
              className="group flex h-full min-h-[22rem] flex-col justify-between border border-hairline bg-cream p-8 transition-[background-color,box-shadow] duration-500 hover:bg-stone hover:shadow-studio md:p-12"
            >
              <span className={eyebrow}>{r.kicker}</span>
              <span>
                <span className="block font-serif text-4xl font-light leading-tight md:text-5xl">{r.title}</span>
                <span className="mt-4 block max-w-md text-sm leading-relaxed text-taupe">{r.body}</span>
                <span className="mt-8 inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.28em] text-cognac">
                  {r.cta}
                  <ArrowUpRight size={14} className="transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </span>
            </PLink>
          </Reveal>
        ))}
      </section>

      <section className="border-t border-hairline bg-cream">
        <div className={`${wrap} py-20 md:py-24`}>
          <Reveal>
            <p className={eyebrow}>How Founders Studio works</p>
            <ol className="mt-10 grid gap-10 md:grid-cols-5 md:gap-6">
              {["Free application", "Discovery call", "Signed proposal", "Invoiced payment", "Your portal"].map((s, i) => (
                <li key={s} className="border-t border-brass pt-5">
                  <span className="font-serif text-4xl font-light italic text-brass">{i + 1}</span>
                  <p className="mt-2 font-serif text-2xl leading-tight">{s}</p>
                </li>
              ))}
            </ol>
            <p className="mt-10 max-w-2xl text-sm leading-relaxed text-taupe">
              Applying is free and commits you to nothing. Nothing is charged until you have signed a proposal and received an invoice.
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
