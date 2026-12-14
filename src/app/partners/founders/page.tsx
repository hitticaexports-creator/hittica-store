import PhotoPlaceholder from "@/components/partners/PhotoPlaceholder";
import PLink from "@/components/partners/PLink";
import Reveal from "@/components/partners/Reveal";
import Stitch from "@/components/partners/Stitch";
import { btnInk, btnLine, eyebrow, wrap } from "@/components/partners/styles";
import { PHOTOS } from "@/lib/partners/photos";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta(
  "/founders",
  "Founders Studio — build a leather brand of your own",
  "Launch your own leather brand with Hittica: catalog or custom product, a first consignment shipment, packaging, a website and shared ownership.",
);

const INCLUDED: [string, string][] = [
  ["Launch fee", "A proposed $999, invoiced only after you sign your proposal."],
  ["First shipment", "Product with a target retail value of $4,000, supplied on consignment. It is inventory, not cash."],
  ["Personalised packaging", "Packaging carrying your brand, designed with you."],
  ["Website and hosting", "A brand website for your products, with 12 months of hosting included."],
  ["Social, three months", "Proposed: three months of basic organic social media support."],
  ["Ownership", "50:50 brand ownership, with distributable profits shared as set out in the agreements you sign."],
];

const STEPS: [string, string][] = [
  ["Free application", "Tell us about the brand you imagine. It takes a few minutes and costs nothing."],
  ["Discovery", "A conversation about your audience, products and goals, so the proposal is built on facts."],
  ["Signed proposal", "A written proposal with the final scope and terms. You decide whether to sign."],
  ["Invoiced payment", "The launch fee is invoiced after signature. No automatic checkout, no card taken on this site."],
  ["Portal", "Your founder portal opens for milestones, approvals and documents (coming in a later release)."],
];

export default function FoundersPage() {
  return (
    <>
      <section className="border-b border-hairline">
        <div className={`${wrap} grid gap-12 pb-16 pt-14 md:pb-24 md:pt-24 lg:grid-cols-[1.2fr_1fr] lg:items-end`}>
          <div>
            <p className={`${eyebrow} partner-rise`}>Founders Studio</p>
            <h1 className="partner-rise mt-6 font-serif text-[clamp(2.9rem,8vw,7rem)] font-light leading-[0.92] tracking-[-0.02em] [animation-delay:120ms]">
              Build a leather brand <em className="text-cognac">of your own.</em>
            </h1>
            <Stitch className="mt-8 h-4 w-full max-w-md text-brass" />
            <p className="partner-rise mt-8 max-w-xl text-base leading-relaxed text-taupe [animation-delay:240ms]">
              Founders Studio pairs you with the Hittica atelier: product from our catalog or developed to your design, packaging, a website, and a first shipment to sell. The figures below are our current proposal; the final terms are in the proposal you sign.
            </p>
            <div className="partner-rise mt-10 flex flex-wrap gap-3 [animation-delay:340ms]">
              <PLink href="/apply" className={btnInk}>Start your free application</PLink>
              <PLink href="/portal" className={btnLine}>Founder login</PLink>
            </div>
          </div>
          <PhotoPlaceholder photo={PHOTOS.founders} priority className="partner-rise aspect-[4/5] [animation-delay:200ms]" />
        </div>
      </section>

      <section className={`${wrap} py-20 md:py-28`}>
        <Reveal>
          <p className={eyebrow}>Two ways to begin</p>
          <h2 className="mt-4 max-w-3xl font-serif text-4xl font-light leading-tight md:text-6xl">Catalog or custom design.</h2>
        </Reveal>
        <div className="mt-12 grid gap-px bg-hairline md:grid-cols-2">
          {[
            ["Catalog", "Choose from Hittica's existing designs and put your brand on them. The faster route, with less to decide up front."],
            ["Custom design", "Develop your own pieces with our atelier: your shapes, materials and details. More decisions, and more that is yours. Timelines and costs are scoped in discovery."],
          ].map(([t, b], i) => (
            <Reveal key={t} delay={i * 0.1} className="bg-canvas p-8 md:p-12">
              <h3 className="font-serif text-3xl">{t}</h3>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-taupe">{b}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-y border-hairline bg-cream">
        <div className={`${wrap} py-20 md:py-28`}>
          <Reveal>
            <p className={eyebrow}>What is proposed</p>
            <h2 className="mt-4 max-w-3xl font-serif text-4xl font-light leading-tight md:text-6xl">One launch, set out plainly.</h2>
          </Reveal>
          <dl className="mt-12 divide-y divide-hairline border-y border-hairline">
            {INCLUDED.map(([k, v], i) => (
              <Reveal key={k} delay={Math.min(i, 3) * 0.05} className="grid gap-2 py-6 md:grid-cols-[16rem_1fr] md:gap-10">
                <dt className="font-serif text-2xl">{k}</dt>
                <dd className="text-sm leading-relaxed text-taupe">{v}</dd>
              </Reveal>
            ))}
          </dl>
          <p className="mt-8 max-w-2xl text-sm leading-relaxed text-taupe">
            We do not promise sales or earnings. Results depend on your brand, your audience and your effort, and profit distributions depend on actual sales and the agreements you sign.
          </p>
        </div>
      </section>

      <section className={`${wrap} py-20 md:py-28`}>
        <Reveal>
          <p className={eyebrow}>The journey</p>
          <h2 className="mt-4 font-serif text-4xl font-light leading-tight md:text-6xl">Five steps, one at a time.</h2>
        </Reveal>
        <ol className="mt-12 grid gap-10 md:grid-cols-5 md:gap-6">
          {STEPS.map(([t, b], i) => (
            <Reveal as="li" key={t} delay={i * 0.06} className="border-t border-brass pt-5">
              <span className="font-serif text-4xl font-light italic text-brass">{i + 1}</span>
              <h3 className="mt-2 font-serif text-2xl leading-tight">{t}</h3>
              <p className="mt-3 text-sm leading-relaxed text-taupe">{b}</p>
            </Reveal>
          ))}
        </ol>
        <div className="mt-14">
          <PLink href="/apply" className={btnInk}>Start your free application</PLink>
        </div>
      </section>
    </>
  );
}
