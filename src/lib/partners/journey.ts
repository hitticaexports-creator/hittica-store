/* Hittica Partners — statuses and labels (client-safe). */

export const FOUNDER_JOURNEY = ["APPLIED", "DISCOVERY", "PROPOSAL_SENT", "PROPOSAL_SIGNED", "INVOICED", "PAID", "PORTAL_ACTIVE"] as const;
export const FOUNDER_STATUSES = [...FOUNDER_JOURNEY, "DECLINED", "CLOSED"] as const;
export type FounderStatus = (typeof FOUNDER_STATUSES)[number];

export const founderStatusLabel = (s: string) =>
  ({
    APPLIED: "Applied",
    DISCOVERY: "Discovery",
    PROPOSAL_SENT: "Proposal sent",
    PROPOSAL_SIGNED: "Proposal signed",
    INVOICED: "Invoiced",
    PAID: "Paid",
    PORTAL_ACTIVE: "Portal active",
    DECLINED: "Declined",
    CLOSED: "Closed",
  })[s] ?? s;

/** Next stage in the approved journey, or null when finished / off-journey. */
export const nextFounderStatus = (s: string): FounderStatus | null => {
  const i = (FOUNDER_JOURNEY as readonly string[]).indexOf(s);
  return i >= 0 && i < FOUNDER_JOURNEY.length - 1 ? FOUNDER_JOURNEY[i + 1] : null;
};

export const RFQ_STATUSES = ["NEW", "REVIEWING", "QUOTED", "CLOSED"] as const;
export type RfqStatus = (typeof RFQ_STATUSES)[number];
export const rfqStatusLabel = (s: string) => ({ NEW: "New", REVIEWING: "Reviewing", QUOTED: "Quoted", CLOSED: "Closed" })[s] ?? s;
export const nextRfqStatus = (s: string): RfqStatus | null => {
  const i = (RFQ_STATUSES as readonly string[]).indexOf(s);
  return i >= 0 && i < RFQ_STATUSES.length - 1 ? RFQ_STATUSES[i + 1] : null;
};

export const FOUNDER_TRACKS = [
  ["CATALOG", "Catalog — choose from Hittica's existing designs"],
  ["CUSTOM", "Custom — develop your own designs"],
  ["UNSURE", "Not sure yet — advise me"],
] as const;

export const FOUNDER_STAGES = [
  ["IDEA", "Idea stage"],
  ["EARLY", "Early — brand started, not yet selling"],
  ["SELLING", "Already selling"],
] as const;

export const RFQ_TIMINGS = [
  ["ASAP", "As soon as possible"],
  ["1_3_MONTHS", "Within 1–3 months"],
  ["3_6_MONTHS", "In 3–6 months"],
  ["PLANNING", "Just planning"],
] as const;

export const FOUNDER_CATEGORIES = ["Belts", "Wallets", "Bags", "Jackets", "Shoes", "Sandals"] as const;

export const RFQ_MAX_LINES = 20;
