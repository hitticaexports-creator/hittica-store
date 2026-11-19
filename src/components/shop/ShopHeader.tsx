import Link from "next/link";

export default function ShopHeader({
  eyebrow,
  title,
  italic,
  blurb,
  crumbs,
}: {
  eyebrow: string;
  title: string;
  italic?: string;
  blurb: string;
  crumbs: { href: string; label: string }[];
}) {
  return (
    <header className="mx-auto w-full max-w-[1500px] px-5 pb-12 pt-32 md:px-10 md:pt-40">
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-bone/40">
          {crumbs.map((c, i) => (
            <li key={c.href} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden>/</span>}
              {i === crumbs.length - 1 ? (
                <span aria-current="page" className="text-bone/70">{c.label}</span>
              ) : (
                <Link href={c.href} className="hover:text-gold">{c.label}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="mt-10 grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="font-display text-[11px] uppercase tracking-[0.4em] text-gold">{eyebrow}</p>
          <h1 className="mt-5 font-serif text-[clamp(3.5rem,10vw,9rem)] font-light leading-[0.85] tracking-[-0.02em]">
            {title} {italic && <em className="text-cognac">{italic}</em>}
          </h1>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-bone/55 md:text-right">{blurb}</p>
      </div>
    </header>
  );
}
