import type { ReactNode } from "react";

export const input = "w-full border border-hairline bg-cream px-3 py-2.5 text-sm text-ink placeholder:text-taupe/70 focus:border-cognac focus:outline-none";
export const lab = "mb-1.5 block font-display text-[9px] uppercase tracking-[0.26em] text-taupe";

export function Panel({ title, kicker, children, id }: { title: string; kicker?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border border-hairline bg-cream/60 p-5 md:p-7">
      {kicker && <p className="font-display text-[9px] uppercase tracking-[0.3em] text-cognac">{kicker}</p>}
      <h2 className="mt-1 font-serif text-2xl md:text-3xl">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const TONE: Record<string, string> = {
  DONE: "text-ink border-ink/30", APPROVED: "text-ink border-ink/30", RECEIVED: "text-ink border-ink/30", RESTOCKED: "text-ink border-ink/30", SHIPPED: "text-ink border-ink/30", PAID: "text-ink border-ink/30", SIGNED_OFF: "text-ink border-ink/30",
  BLOCKED: "text-cognac border-cognac/50", DECLINED: "text-cognac border-cognac/50", REJECTED: "text-cognac border-cognac/50", CHANGES_REQUESTED: "text-cognac border-cognac/50", VOID: "text-cognac border-cognac/50",
};
export const Badge = ({ s }: { s: string }) => (
  <span className={`inline-block whitespace-nowrap border px-2 py-0.5 font-display text-[8px] uppercase tracking-[0.2em] ${TONE[s] ?? "text-taupe border-hairline"}`}>{s.replace(/_/g, " ")}</span>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="border border-dashed border-hairline p-5 text-sm text-taupe">{children}</p>;
export const when = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
export const money = (cents: number, cur = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(cents / 100);
export const Demo = () => <span className="ml-2 border border-brass px-1.5 py-0.5 font-display text-[8px] uppercase tracking-[0.2em] text-brass">Demo data</span>;
