import type { ReactNode } from "react";
import { eyebrow, wrap } from "@/components/partners/styles";

/** Standard inner-page header + body slot. */
export default function Page({ kicker, title, intro, narrow = false, children }: { kicker: string; title: ReactNode; intro?: ReactNode; narrow?: boolean; children?: ReactNode }) {
  return (
    <div className={`${wrap} ${narrow ? "max-w-[900px]" : ""} pb-24 pt-14 md:pb-32 md:pt-24`}>
      <p className={`${eyebrow} partner-rise`}>{kicker}</p>
      <h1 className="partner-rise mt-5 font-serif text-[clamp(2.6rem,7vw,5.5rem)] font-light leading-[0.95] tracking-[-0.02em] [animation-delay:100ms]">{title}</h1>
      {intro && <p className="partner-rise mt-6 max-w-2xl text-base leading-relaxed text-taupe [animation-delay:200ms]">{intro}</p>}
      {children && <div className="mt-12 md:mt-16">{children}</div>}
    </div>
  );
}
