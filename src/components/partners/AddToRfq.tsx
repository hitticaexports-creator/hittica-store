"use client";

import { Check, Plus } from "lucide-react";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine } from "@/components/partners/styles";
import { rfq, useRfqLines } from "@/lib/partners/rfq-store";

export default function AddToRfq({ reference, title, category, compact = false }: { reference: string; title: string; category: string; compact?: boolean }) {
  const lines = useRfqLines();
  const added = lines.some((l) => l.reference === reference);
  const size = compact ? "!px-4 !py-3" : "";
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => (added ? rfq.remove(reference) : rfq.add({ reference, title, category }))} aria-pressed={added} className={`${added ? btnLine : btnInk} ${size}`}>
        {added ? <Check size={14} /> : <Plus size={14} />}
        {added ? "In your request" : "Add to request"}
      </button>
      {added && <PLink href="/trade/rfq" className={`${btnInk} ${size}`}>Review request ({lines.length})</PLink>}
    </div>
  );
}
