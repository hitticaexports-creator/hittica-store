import PLink from "@/components/partners/PLink";
import { eyebrow, wrap } from "@/components/partners/styles";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "Founders Studio", links: [["The programme", "/founders"], ["Apply", "/apply"], ["Founder login", "/portal"]] },
  { title: "B2B Trade", links: [["Trade overview", "/trade"], ["Equestrian", "/trade/equestrian"], ["Pet", "/trade/pet"], ["Request a quote", "/trade/rfq"]] },
  { title: "Hittica Partners", links: [["About", "/about"], ["Contact", "/contact"], ["Privacy", "/privacy"]] },
];

export default function PartnerFooter() {
  return (
    <footer className="mt-auto border-t border-hairline bg-cream">
      <div className={`${wrap} py-16`}>
        <div className="grid gap-12 md:grid-cols-[1.3fr_2fr]">
          <div>
            <p className="font-serif text-4xl font-light italic">Hittica</p>
            <p className={`${eyebrow} mt-2`}>Partners</p>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-taupe">
              Founders Studio and B2B Trade for leather brands, retailers and makers. Looking for the retail collection? That lives on Hittica&rsquo;s retail site, not here.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {COLS.map((c) => (
              <nav key={c.title} aria-label={c.title}>
                <h2 className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">{c.title}</h2>
                <ul className="mt-5 space-y-3">
                  {c.links.map(([label, href]) => (
                    <li key={href}>
                      <PLink href={href} className="text-sm transition-colors hover:text-cognac">{label}</PLink>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <p className="mt-14 border-t border-hairline pt-6 font-display text-[10px] uppercase tracking-[0.3em] text-taupe">© Hittica · Partners programme</p>
      </div>
    </footer>
  );
}
