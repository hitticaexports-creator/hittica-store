const ITEMS = ["Full-grain leather", "Handcrafted", "Lifetime warranty", "Worldwide shipping"];

/** Infinite editorial marquee. Content is duplicated so the loop is seamless. */
export default function Marquee() {
  const run = [...ITEMS, ...ITEMS];
  return (
    <section aria-label="Hittica promises" className="relative overflow-hidden border-y border-bone/10 bg-espresso/30 py-6">
      <p className="sr-only">{ITEMS.join(", ")}</p>
      <div aria-hidden className="flex w-max animate-marquee">
        {[0, 1].map((copy) => (
          <ul key={copy} className="flex shrink-0 items-center">
            {run.map((t, i) => (
              <li key={`${copy}-${i}`} className="flex items-center">
                <span
                  className={`px-8 font-display text-[clamp(0.85rem,1.4vw,1.05rem)] uppercase tracking-[0.42em] ${
                    i % 2 ? "text-bone/45" : "text-bone"
                  }`}
                >
                  {t}
                </span>
                <span className="font-serif text-xl italic text-gold">✦</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
