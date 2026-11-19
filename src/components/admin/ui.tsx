import type { ReactNode } from "react";
import { STATUS_TONE, statusLabel } from "@/lib/admin/constants";

/* Admin design primitives — editorial, hairline-ruled, cream inputs. */

export const field =
  "w-full border border-hairline bg-cream px-3.5 py-2.5 font-sans text-sm text-ink placeholder:text-taupe/60 transition-colors focus:border-cognac focus:outline-none disabled:opacity-60";

export const labelText = "mb-1.5 block font-display text-[10px] uppercase tracking-[0.28em] text-taupe";

export const btnInk =
  "inline-flex items-center justify-center gap-2 bg-ink px-5 py-2.5 font-display text-[10px] uppercase tracking-[0.28em] text-canvas transition-colors duration-300 hover:bg-cognac disabled:cursor-not-allowed disabled:bg-ink/15 disabled:text-taupe";

export const btnLine =
  "inline-flex items-center justify-center gap-2 border border-ink/20 bg-cream/60 px-5 py-2.5 font-display text-[10px] uppercase tracking-[0.28em] text-ink transition-colors duration-300 hover:border-cognac hover:text-cognac disabled:opacity-40";

export const btnQuiet =
  "inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.28em] text-taupe transition-colors hover:text-cognac disabled:opacity-40";

export const th = "px-4 py-3 text-left font-display text-[9px] font-normal uppercase tracking-[0.3em] text-taupe";
export const td = "px-4 py-3.5 align-middle";

export function PageHeader({
  eyebrow,
  title,
  italic,
  children,
  description,
}: {
  eyebrow: string;
  title: string;
  italic?: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 border-b border-hairline pb-8">
      <div className="min-w-0">
        <p className="font-display text-[10px] uppercase tracking-[0.4em] text-cognac">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-[clamp(2.4rem,4.4vw,3.75rem)] font-light leading-[0.95] tracking-tight">
          {title} {italic && <em className="text-cognac">{italic}</em>}
        </h1>
        {description && <p className="mt-3 max-w-xl text-sm text-taupe">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

export function Pill({ status, children }: { status: string; children?: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.22em] ${
        STATUS_TONE[status] ?? "border-ink/20 text-taupe"
      }`}
    >
      {children ?? statusLabel(status)}
    </span>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">{children}</h2>
      {action}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelText}>{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-taupe">{hint}</span>}
    </label>
  );
}

export function Skeleton({ className = "h-96" }: { className?: string }) {
  return <div className={`animate-pulse bg-stone/60 ${className}`} />;
}
