"use client";

import Link from "next/link";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { btnInk, btnLine } from "@/components/admin/ui";

/** Print / save-as-PDF controls (hidden on paper). */
export default function InvoiceActions({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  function print() {
    const prev = document.title;
    // Browsers use the document title as the default PDF filename.
    document.title = `Hittica-invoice-${orderNumber}`;
    window.print();
    document.title = prev;
  }
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 print:hidden">
      <Link href={`/admin/orders/${orderId}`} className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac">
        <ArrowLeft className="size-3.5" strokeWidth={1.25} /> Back to order
      </Link>
      <div className="flex gap-3">
        <a href={`/api/admin/orders/${orderId}/invoice`} download className={btnLine}>
          <Download className="size-3.5" strokeWidth={1.5} /> Download PDF
        </a>
        <button type="button" onClick={print} className={btnInk}>
          <Printer className="size-3.5" strokeWidth={1.5} /> Print
        </button>
      </div>
    </div>
  );
}
