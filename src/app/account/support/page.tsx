import type { Metadata } from "next";
import { Suspense } from "react";
import SupportForm from "@/components/account/SupportForm";
import { getSupportData } from "@/lib/account";

export const metadata: Metadata = { title: "Support" };

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

const STATUS_TONE: Record<string, string> = {
  OPEN: "border-cognac/40 text-cognac",
  IN_PROGRESS: "border-ink/35 text-ink/80",
  RESOLVED: "border-ink/20 text-taupe",
  CLOSED: "border-ink/20 text-taupe/70",
};

async function Support() {
  const { tickets, orders } = await getSupportData();
  return (
    <div className="mt-10 grid grid-cols-1 gap-14 xl:grid-cols-[1.1fr_1fr]">
      <SupportForm orders={orders} />
      <section aria-labelledby="tickets-title">
        <h2 id="tickets-title" className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">
          Your tickets
        </h2>
        {tickets.length === 0 ? (
          <p className="mt-6 text-sm text-taupe">No tickets yet.</p>
        ) : (
          <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
            {tickets.map((t) => (
              <li key={t.id} className="py-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.25em] ${STATUS_TONE[t.status]}`}>
                    {t.status.replace("_", " ").toLowerCase()}
                  </span>
                  <span className="text-xs text-taupe">{fmt.format(t.createdAt)}</span>
                  {t.order && <span className="font-display text-[10px] tracking-[0.2em] text-taupe">{t.order.orderNumber}</span>}
                </div>
                <p className="mt-3 font-serif text-xl">{t.subject}</p>
                <p className="mt-2 line-clamp-3 text-sm text-taupe">{t.message}</p>
                {t.adminReply && (
                  <blockquote className="mt-4 border-l border-cognac/60 pl-4 text-sm text-ink/80">
                    <span className="mb-1 block font-display text-[9px] uppercase tracking-[0.3em] text-cognac">Atelier reply</span>
                    {t.adminReply}
                  </blockquote>
                )}
                {t.replies.map((r) => (
                  <blockquote key={r.id} className="mt-4 whitespace-pre-line border-l border-cognac/60 pl-4 text-sm text-ink/80">
                    <span className="mb-1 block font-display text-[9px] uppercase tracking-[0.3em] text-cognac">
                      {r.fromAdmin ? "Atelier reply" : "You"} · {fmt.format(r.createdAt)}
                    </span>
                    {r.body}
                  </blockquote>
                ))}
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
      <p className="mt-4 max-w-lg text-sm text-taupe">
        Sizing, repairs, deliveries — tell us what you need and a specialist will reply within one business day.
      </p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse bg-stone/50" />}>
        <Support />
      </Suspense>
    </>
  );
}
