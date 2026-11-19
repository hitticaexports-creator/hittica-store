"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Inbox, Loader2, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { btnInk, field, labelText, Pill } from "@/components/admin/ui";
import { statusLabel, TICKET_PRIORITIES, TICKET_STATUSES } from "@/lib/admin/constants";
import { adminFetch } from "@/lib/client/admin";
import type { AdminTicket } from "@/lib/admin/queries";

const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(iso));
};
const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const QUICK = [
  "Thank you for reaching out — I'm looking into this now and will update you shortly.",
  "Your parcel is on its way; you can follow it with the tracking number on your order page.",
  "We'd be glad to help. Could you share a photo so our craftsmen can take a look?",
];

function TicketView({ ticket }: { ticket: AdminTicket }) {
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [closeAfter, setCloseAfter] = useState(false);
  const [busy, setBusy] = useState<null | "reply" | "meta">(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);

  async function patch(body: { status?: string; priority?: string }) {
    setBusy("meta");
    setError(null);
    const res = await adminFetch(`/api/admin/support/${ticket.id}`, { method: "PATCH", body });
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      setStatus(ticket.status);
      setPriority(ticket.priority);
      return;
    }
    router.refresh();
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy("reply");
    setError(null);
    const res = await adminFetch<{ status: string }>(`/api/admin/support/${ticket.id}`, {
      method: "POST",
      body: { body: reply, ...(closeAfter ? { status: "RESOLVED" } : {}) },
    });
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setReply("");
    setCloseAfter(false);
    setStatus(res.data.status as AdminTicket["status"]);
    router.refresh();
  }

  return (
    <article className="min-w-0">
      <header className="border-b border-hairline pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Pill status={ticket.status} />
          <Pill status={ticket.priority}>{statusLabel(ticket.priority)} priority</Pill>
          {ticket.order && (
            <Link href={`/admin/orders/${ticket.order.id}`} className="font-display text-[10px] tracking-[0.18em] text-cognac hover:underline">
              {ticket.order.orderNumber}
            </Link>
          )}
        </div>
        <h2 className="mt-4 font-serif text-3xl leading-tight">{ticket.subject}</h2>
        <p className="mt-2 text-sm text-taupe">
          {ticket.name ?? "Client"} ·{" "}
          <a href={`mailto:${ticket.email}`} className="text-cognac hover:underline">
            {ticket.email}
          </a>{" "}
          · opened {stamp.format(new Date(ticket.createdAt))}
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <label className="min-w-[160px]">
            <span className={labelText}>Status</span>
            <select
              value={status}
              disabled={busy !== null}
              onChange={(e) => {
                setStatus(e.target.value as AdminTicket["status"]);
                patch({ status: e.target.value });
              }}
              className={field}
            >
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[160px]">
            <span className={labelText}>Priority</span>
            <select
              value={priority}
              disabled={busy !== null}
              onChange={(e) => {
                setPriority(e.target.value as AdminTicket["priority"]);
                patch({ priority: e.target.value });
              }}
              className={field}
            >
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {statusLabel(p)}
                </option>
              ))}
            </select>
          </label>
          {busy === "meta" && <Loader2 className="mt-8 size-4 animate-spin text-cognac" strokeWidth={1.5} />}
        </div>
      </header>

      <ol className="space-y-6 py-7">
        <li className="max-w-[85%]">
          <p className="font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
            {ticket.name ?? "Client"} · {stamp.format(new Date(ticket.createdAt))}
          </p>
          <p className="mt-2 whitespace-pre-line border border-hairline bg-cream px-5 py-4 text-sm leading-relaxed">{ticket.message}</p>
        </li>
        {ticket.legacyReply && (
          <li className="ml-auto max-w-[85%]">
            <p className="text-right font-display text-[9px] uppercase tracking-[0.3em] text-cognac">Atelier</p>
            <p className="mt-2 whitespace-pre-line border-l border-brass bg-stone/60 px-5 py-4 text-sm leading-relaxed">{ticket.legacyReply}</p>
          </li>
        )}
        {ticket.replies.map((r) => (
          <li key={r.id} className={r.fromAdmin ? "ml-auto max-w-[85%]" : "max-w-[85%]"}>
            <p className={`font-display text-[9px] uppercase tracking-[0.3em] ${r.fromAdmin ? "text-right text-cognac" : "text-taupe"}`}>
              {r.author} · {stamp.format(new Date(r.createdAt))}
            </p>
            <p
              className={`mt-2 whitespace-pre-line px-5 py-4 text-sm leading-relaxed ${
                r.fromAdmin ? "border-l border-brass bg-stone/60" : "border border-hairline bg-cream"
              }`}
            >
              {r.body}
            </p>
          </li>
        ))}
      </ol>

      <form onSubmit={send} className="border-t border-hairline pt-6">
        <label className={labelText} htmlFor={`reply-${ticket.id}`}>
          Reply to {ticket.name?.split(" ")[0] ?? "client"}
        </label>
        <div className="mb-3 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setReply((r) => (r ? `${r}\n\n${q}` : q))}
              className="max-w-[260px] truncate border border-hairline px-3 py-1.5 text-left text-xs text-taupe transition-colors hover:border-cognac hover:text-ink"
            >
              {q}
            </button>
          ))}
        </div>
        <textarea
          id={`reply-${ticket.id}`}
          rows={5}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Write a considered reply…"
          className={`${field} resize-y leading-relaxed`}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-taupe">
            <input type="checkbox" checked={closeAfter} onChange={(e) => setCloseAfter(e.target.checked)} className="size-4 accent-[var(--ink)]" />
            Mark as resolved
          </label>
          <button type="submit" disabled={busy !== null || reply.trim().length < 2} className={btnInk}>
            {busy === "reply" ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} /> : <Send className="size-3.5" strokeWidth={1.5} />}
            Send reply
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-cognac">
            {error}
          </p>
        )}
      </form>
    </article>
  );
}

/** Two-pane help desk: ticket list (filtered server-side) + conversation. */
export default function SupportDesk({ tickets, initialId }: { tickets: AdminTicket[]; initialId: string | null }) {
  const [selected, setSelected] = useState<string | null>(
    initialId && tickets.some((t) => t.id === initialId) ? initialId : (tickets[0]?.id ?? null),
  );
  const detail = useRef<HTMLDivElement>(null);
  const ticket = tickets.find((t) => t.id === selected) ?? null;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selected) url.searchParams.set("ticket", selected);
    else url.searchParams.delete("ticket");
    window.history.replaceState(window.history.state, "", url);
  }, [selected]);

  if (!tickets.length) {
    return (
      <div className="flex flex-col items-center gap-3 border-y border-hairline py-20 text-center">
        <Inbox className="size-6 text-brass" strokeWidth={1} />
        <p className="font-serif text-2xl">All quiet.</p>
        <p className="text-sm text-taupe">No tickets in this view.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[360px_1fr]">
      <ul className="divide-y divide-hairline self-start border-y border-hairline lg:sticky lg:top-8 lg:max-h-[calc(100svh-4rem)] lg:overflow-y-auto" data-lenis-prevent>
        {tickets.map((t) => {
          const active = t.id === selected;
          const last = t.replies.at(-1);
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(t.id);
                  if (window.innerWidth < 1024) detail.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                aria-current={active ? "true" : undefined}
                className={`relative block w-full px-4 py-4 text-left transition-colors ${active ? "bg-stone/70" : "hover:bg-stone/30"}`}
              >
                <span aria-hidden className={`absolute inset-y-3 left-0 w-px bg-brass transition-transform ${active ? "scale-y-100" : "scale-y-0"}`} />
                <span className="flex items-center justify-between gap-3">
                  <Pill status={t.status} />
                  <span className="text-[11px] text-taupe">{ago(t.updatedAt)}</span>
                </span>
                <span className="mt-2 block truncate font-serif text-lg leading-snug">{t.subject}</span>
                <span className="mt-0.5 block truncate text-xs text-taupe">
                  {t.name ?? t.email}
                  {t.priority === "URGENT" || t.priority === "HIGH" ? <span className="text-cognac"> · {statusLabel(t.priority)}</span> : null}
                </span>
                <span className="mt-1.5 line-clamp-1 text-xs text-ink/60">{last ? `↳ ${last.body}` : t.message}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div ref={detail} className="scroll-mt-24">
        {ticket ? (
          <TicketView key={`${ticket.id}-${ticket.updatedAt}`} ticket={ticket} />
        ) : (
          <p className="py-20 text-center text-sm text-taupe">Select a ticket.</p>
        )}
      </div>
    </div>
  );
}
