import type { Metadata } from "next";
import { Suspense } from "react";
import SupportForm from "@/components/account/SupportForm";
import { getSupportData } from "@/lib/account";

export const metadata: Metadata = { title: "Support" };

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

const STATUS_TONE: Record<string, string> = {
  OPEN: "border-gold/40 text-gold",
  IN_PROGRESS: "border-bone/30 text-bone/80",
  RESOLVED: "border-bone/15 text-bone/45",
  CLOSED: "border-bone/15 text-bone/35",
};

async function Support() {
  const { tickets, orders } = await getSupportData();
  return (
    <div className="mt-10 grid grid-cols-1 gap-14 xl:grid-cols-[1.1fr_1fr]">
      <SupportForm orders={orders} />
      <section aria-labelledby="tickets-title">
        <h2 id="tickets-title" className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/45">
          Your tickets
        </h2>
        {tickets.length === 0 ? (
          <p className="mt-6 text-sm text-bone/45">No tickets yet.</p>
        ) : (
          <ul className="mt-5 divide-y divide-bone/10 border-y border-bone/10">
            {tickets.map((t) => (
              <li key={t.id} className="py-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.25em] ${STATUS_TONE[t.status]}`}>
                    {t.status.replace("_", " ").toLowerCase()}
                  </span>
                  <span className="text-xs text-bone/40">{fmt.format(t.createdAt)}</span>
                  {t.order && <span className="font-display text-[10px] tracking-[0.2em] text-bone/45">{t.order.orderNumber}</span>}
                </div>
                <p className="mt-3 font-serif text-xl">{t.subject}</p>
                <p className="mt-2 line-clamp-3 text-sm text-bone/55">{t.message}</p>
                {t.adminReply && (
                  <blockquote className="mt-4 border-l border-gold/60 pl-4 text-sm text-bone/75">
                    <span className="mb-1 block font-display text-[9px] uppercase tracking-[0.3em] text-gold">Atelier reply</span>
                    {t.adminReply}
                  </blockquote>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function SupportPage() {
  return (
    <>
      <h1 className="font-serif text-[clamp(2.75rem,6vw,5rem)] font-light leading-none">
        Client <em className="text-cognac">care</em>
      </h1>
      <p className="mt-4 max-w-lg text-sm text-bone/50">
        Sizing, repairs, deliveries — tell us what you need and a specialist will reply within one business day.
      </p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse bg-bone/[0.02]" />}>
        <Support />
      </Suspense>
    </>
  );
}
