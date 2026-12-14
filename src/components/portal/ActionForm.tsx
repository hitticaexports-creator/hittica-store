"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/lib/portal/actions";

const BTN = "inline-flex items-center justify-center bg-ink px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] text-canvas transition-colors hover:bg-cognac disabled:opacity-40";
const BTN_LINE = "inline-flex items-center justify-center border border-ink/25 px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] text-ink transition-colors hover:border-cognac hover:text-cognac disabled:opacity-40";

/** Runs a server action, shows its result and refreshes the page data. */
export default function ActionForm({
  action, children, submit, line = false, confirm, className = "", showData = false,
}: {
  action: (fd: FormData) => Promise<Result>;
  children?: ReactNode;
  submit: string;
  line?: boolean;
  confirm?: string;
  className?: string;
  /** Show the action's returned `message` (e.g. a one-time link) prominently. */
  showData?: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Result | null>(null);
  return (
    <form
      ref={ref}
      className={className}
      action={(fd) => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action(fd);
          setRes(r);
          if (r.ok) { ref.current?.reset(); router.refresh(); }
        });
      }}
    >
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={line ? BTN_LINE : BTN}>{pending ? "Working…" : submit}</button>
        {res && !res.ok && <p role="alert" className="text-xs text-cognac">{res.error}</p>}
        {res?.ok && !showData && <p role="status" className="text-xs text-taupe">{res.message}</p>}
      </div>
      {res?.ok && showData && <p role="status" className="mt-3 break-all border border-brass bg-cream p-3 text-xs">{res.message}</p>}
    </form>
  );
}
