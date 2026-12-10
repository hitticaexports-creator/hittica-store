/* Client-safe admin constants. */

/** A variant at or below this many units raises a low-stock alert (small-batch stock runs thin). */
export const LOW_STOCK = 1;

export const ORDER_STATUSES = ["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"] as const;
export type OrderStatusKey = (typeof ORDER_STATUSES)[number];

export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
export type TicketStatusKey = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type TicketPriorityKey = (typeof TICKET_PRIORITIES)[number];

export const statusLabel = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace("_", " ");

/** Pill tone per status — ink/cognac/taupe only (no traffic-light colors). */
export const STATUS_TONE: Record<string, string> = {
  PENDING: "border-ink/20 text-taupe",
  PAID: "border-ink/35 text-ink",
  PROCESSING: "border-brass/70 text-ink",
  SHIPPED: "border-ink/60 text-ink",
  DELIVERED: "border-ink bg-ink text-canvas",
  CANCELLED: "border-cognac/40 text-cognac",
  REFUNDED: "border-cognac/40 text-cognac",
  OPEN: "border-cognac/50 text-cognac",
  IN_PROGRESS: "border-brass/70 text-ink",
  RESOLVED: "border-ink/25 text-taupe",
  CLOSED: "border-ink/15 text-taupe/80",
  UNPAID: "border-ink/20 text-taupe",
  FAILED: "border-cognac/40 text-cognac",
  LOW: "border-ink/15 text-taupe",
  MEDIUM: "border-ink/30 text-ink/80",
  HIGH: "border-cognac/50 text-cognac",
  URGENT: "border-cognac bg-cognac text-canvas",
  DRAFT: "border-ink/20 text-taupe",
  PUBLISHED: "border-ink bg-ink text-canvas",
  NEW: "border-cognac/50 text-cognac",
  QUOTED: "border-brass/70 text-ink",
};
