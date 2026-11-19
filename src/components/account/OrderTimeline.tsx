import { Check } from "lucide-react";

const STEPS = [
  { key: "PENDING", label: "Order placed" },
  { key: "PAID", label: "Payment confirmed" },
  { key: "PROCESSING", label: "In the atelier" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Vertical tracking timeline derived from order status. */
export default function OrderTimeline({
  status,
  createdAt,
  updatedAt,
  trackingNumber,
}: {
  status: string;
  createdAt: Date;
  updatedAt: Date;
  trackingNumber: string | null;
}) {
  if (status === "CANCELLED" || status === "REFUNDED") {
    return (
      <p className="border border-cognac/40 px-5 py-4 text-sm text-cognac">
        This order was {status.toLowerCase()} on {fmt.format(updatedAt)}.
      </p>
    );
  }

  const current = STEPS.findIndex((s) => s.key === status);

  return (
    <ol className="relative">
      {STEPS.map((s, i) => {
        const done = i <= current;
        const isCurrent = i === current;
        return (
          <li key={s.key} className="relative grid grid-cols-[auto_1fr] gap-5 pb-8 last:pb-0">
            {i < STEPS.length - 1 && (
              <span
                aria-hidden
                className={`absolute left-[11px] top-7 h-[calc(100%-1.75rem)] w-px ${i < current ? "bg-gold" : "bg-bone/15"}`}
              />
            )}
            <span
              className={`relative grid size-6 place-items-center rounded-full border ${
                done ? "border-gold bg-gold text-obsidian" : "border-bone/20 text-transparent"
              } ${isCurrent ? "ring-4 ring-gold/20" : ""}`}
            >
              <Check className="size-3" strokeWidth={2} />
            </span>
            <div>
              <p className={`font-serif text-xl leading-6 ${done ? "text-bone" : "text-bone/35"}`}>{s.label}</p>
              <p className="mt-1 text-xs text-bone/45">
                {i === 0 && fmt.format(createdAt)}
                {isCurrent && i > 0 && `Updated ${fmt.format(updatedAt)}`}
                {s.key === "SHIPPED" && done && trackingNumber && (
                  <span className="block font-display tracking-[0.15em] text-gold">Tracking · {trackingNumber}</span>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "DELIVERED"
      ? "border-gold/40 text-gold"
      : status === "CANCELLED" || status === "REFUNDED"
        ? "border-cognac/50 text-cognac"
        : "border-bone/20 text-bone/70";
  return (
    <span className={`inline-block border px-2.5 py-1 font-display text-[9px] uppercase tracking-[0.25em] ${tone}`}>
      {status.replace("_", " ").toLowerCase()}
    </span>
  );
}
