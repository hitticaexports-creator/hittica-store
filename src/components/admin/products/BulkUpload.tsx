"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { btnInk, btnLine, Pill, SectionTitle } from "@/components/admin/ui";
import Overlay from "@/components/ui/Overlay";
import { categoryLabel } from "@/lib/format";
import { formatMoney } from "@/lib/currency";

type Issue = { row: number; name: string; reason: string };
type ReadyRow = {
  row: number;
  name: string;
  category: string;
  price: number;
  stock: number;
  color: string;
  sizes: string[];
  images: number;
  isActive: boolean;
  featured: boolean;
  heroFeatured: boolean;
};
type Preview = { ready: ReadyRow[]; invalid: Issue[]; duplicates: Issue[] };
type Result =
  | { row: number; name: string; status: "created"; slug: string; sku: string; isActive: boolean; images: number }
  | { row: number; name: string; status: "failed"; reason: string };

type Phase =
  | { step: "pick" }
  | { step: "checking" }
  | { step: "preview"; preview: Preview }
  | { step: "importing"; preview: Preview; results: Result[] }
  | { step: "done"; preview: Preview; results: Result[]; fatal: string | null };

function IssueList({ title, items, tone }: { title: string; items: Issue[]; tone: "fail" | "skip" }) {
  if (!items.length) return null;
  return (
    <div>
      <SectionTitle>
        {title} · {items.length}
      </SectionTitle>
      <ul className="mt-3 max-h-48 divide-y divide-hairline overflow-y-auto border-y border-hairline text-sm" data-lenis-prevent>
        {items.map((i) => (
          <li key={`${i.row}-${i.reason}`} className="flex gap-4 py-2.5">
            <span className={`w-14 shrink-0 font-display text-[10px] tracking-[0.18em] ${tone === "fail" ? "text-cognac" : "text-taupe"}`}>Row {i.row}</span>
            <span className="min-w-0">
              <span className="block truncate text-ink">{i.name}</span>
              <span className="block text-xs text-taupe">{i.reason}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Preview and import Excel workbooks or grouped product ZIPs. */
export default function BulkUpload({ zipOnly = false }: { zipOnly?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const fileRef = useRef<File | null>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ step: "pick" });
  const [error, setError] = useState<string | null>(null);
  const busy = phase.step === "checking" || phase.step === "importing";

  function reset() {
    fileRef.current = null;
    setPhase({ step: "pick" });
    setError(null);
    if (input.current) input.current.value = "";
  }

  async function check(file: File) {
    fileRef.current = file;
    setError(null);
    setPhase({ step: "checking" });
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/admin/products/bulk-upload?mode=preview", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Preview & { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);
      setPhase({ step: "preview", preview: data });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read the product upload.");
      setPhase({ step: "pick" });
    }
  }

  async function runImport(preview: Preview) {
    const file = fileRef.current;
    if (!file) return;
    setError(null);
    const results: Result[] = [];
    setPhase({ step: "importing", preview, results: [] });
    const form = new FormData();
    form.append("file", file);
    let fatal: string | null = null;
    try {
      const res = await fetch("/api/admin/products/bulk-upload?mode=import", { method: "POST", body: form });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Import failed (${res.status})`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const msg = JSON.parse(line) as { type: string; message?: string } & Result;
          if (msg.type === "row") {
            results.push(msg);
            setPhase({ step: "importing", preview, results: [...results] });
          } else if (msg.type === "error") fatal = msg.message ?? "Import stopped.";
        }
      }
    } catch (err) {
      fatal = err instanceof Error ? err.message : "Import stopped.";
    }
    setPhase({ step: "done", preview, results, fatal });
    router.refresh();
  }

  const created = phase.step === "importing" || phase.step === "done" ? phase.results.filter((r) => r.status === "created") : [];
  const failed: Issue[] =
    phase.step === "importing" || phase.step === "done"
      ? phase.results.flatMap((r) => (r.status === "failed" ? [{ row: r.row, name: r.name, reason: r.reason }] : []))
      : [];

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnLine}>
        <Upload className="size-3.5" strokeWidth={1.5} /> Bulk Upload
      </button>

      <Overlay
        open={open}
        onClose={() => {
          if (busy) return;
          setOpen(false);
          reset();
        }}
        label="Bulk product upload"
        panelClassName="!max-w-3xl"
        showClose={!busy}
      >
        <div className="space-y-7 p-7 sm:p-9">
          <header>
            <p className="font-display text-[10px] uppercase tracking-[0.35em] text-cognac">Catalogue import</p>
            <h2 className="mt-2 font-serif text-3xl">Bulk upload</h2>
            <p className="mt-2 max-w-xl text-sm text-taupe">
              {zipOnly ? "Upload a grouped ZIP from Listing Preparation to create product drafts." :
                "Use the Excel template for individual rows or a grouped ZIP from Hittica Listing Preparation to import one draft per product with all its colors and photos."}
            </p>
            {!zipOnly && <a href="/api/admin/products/bulk-upload/template" download className="mt-3 inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.26em] text-cognac underline underline-offset-4">
              <Download className="size-3" strokeWidth={1.5} /> Download template
            </a>}
          </header>

          {(phase.step === "pick" || phase.step === "checking") && (
            <div>
              <button
                type="button"
                disabled={busy}
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) check(f);
                }}
                className="flex w-full flex-col items-center justify-center gap-3 border border-dashed border-ink/25 bg-cream px-6 py-12 text-center transition-colors hover:border-cognac"
              >
                {phase.step === "checking" ? (
                  <Loader2 className="size-6 animate-spin text-cognac" strokeWidth={1.25} />
                ) : (
                  <FileSpreadsheet className="size-6 text-cognac" strokeWidth={1.25} />
                )}
                <span className="font-display text-[10px] uppercase tracking-[0.26em] text-ink">
                  {phase.step === "checking" ? "Checking the upload…" : zipOnly ? "Choose or drop a grouped ZIP" : "Choose or drop an Excel workbook or grouped ZIP"}
                </span>
                <span className="text-xs text-taupe">{zipOnly ? "" : "Excel up to 500 rows / 5 MB. "}Grouped ZIP up to 10 products / 20 MB. Preview before importing.</span>
              </button>
              <input
                ref={input}
                type="file"
                accept={zipOnly ? ".zip,application/zip" : ".xlsx,.zip,application/zip,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) check(f);
                }}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-cognac">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} /> {error}
            </p>
          )}

          {phase.step === "preview" && (
            <>
              <div className="grid grid-cols-3 border-y border-hairline text-center">
                {[
                  ["Ready to import", phase.preview.ready.length],
                  ["Invalid rows", phase.preview.invalid.length],
                  ["Already exist", phase.preview.duplicates.length],
                ].map(([label, n]) => (
                  <div key={label} className="border-hairline px-3 py-5 [&+&]:border-l">
                    <p className="font-sans text-3xl font-light">{n}</p>
                    <p className="mt-1 font-display text-[9px] uppercase tracking-[0.26em] text-taupe">{label}</p>
                  </div>
                ))}
              </div>
              {phase.preview.ready.length > 0 && (
                <div>
                  <SectionTitle>Will be created</SectionTitle>
                  <div className="mt-3 max-h-64 overflow-auto border-y border-hairline" data-lenis-prevent>
                    <table className="w-full min-w-[620px] text-sm">
                      <thead className="sticky top-0 bg-cream">
                        <tr className="text-left font-display text-[9px] uppercase tracking-[0.26em] text-taupe">
                          <th className="px-2 py-2 font-normal">Row</th>
                          <th className="px-2 py-2 font-normal">Product</th>
                          <th className="px-2 py-2 font-normal">Category</th>
                          <th className="px-2 py-2 text-right font-normal">Price</th>
                          <th className="px-2 py-2 text-right font-normal">Stock</th>
                          <th className="px-2 py-2 font-normal">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {phase.preview.ready.map((r) => (
                          <tr key={r.row}>
                            <td className="px-2 py-2 text-taupe tabular-nums">{r.row}</td>
                            <td className="max-w-[240px] px-2 py-2">
                              <span className="block truncate">{r.name}</span>
                              <span className="text-xs text-taupe">
                                {r.color} · {r.sizes.join(", ")} · {r.images} image{r.images === 1 ? "" : "s"}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-taupe">{categoryLabel(r.category)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{formatMoney(r.price)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{r.stock}</td>
                            <td className="px-2 py-2">
                              <Pill status={r.isActive ? "PAID" : "PENDING"}>{r.isActive ? "Active" : "Draft"}</Pill>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <IssueList title="Invalid — fix and re-upload" items={phase.preview.invalid} tone="fail" />
              <IssueList title="Skipped — already in the catalogue" items={phase.preview.duplicates} tone="skip" />
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => runImport(phase.preview)} disabled={!phase.preview.ready.length} className={btnInk}>
                  Import {phase.preview.ready.length} product{phase.preview.ready.length === 1 ? "" : "s"}
                </button>
                <button type="button" onClick={reset} className={btnLine}>
                  Choose another file
                </button>
              </div>
            </>
          )}

          {(phase.step === "importing" || phase.step === "done") && (
            <>
              <div>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2">
                    {phase.step === "importing" ? (
                      <Loader2 className="size-4 animate-spin text-cognac" strokeWidth={1.5} />
                    ) : (
                      <Check className="size-4 text-ink" strokeWidth={1.5} />
                    )}
                    {phase.step === "importing" ? "Downloading images and creating products…" : "Import finished"}
                  </span>
                  <span className="tabular-nums text-taupe">
                    {phase.results.length} / {phase.preview.ready.length}
                  </span>
                </div>
                <div className="mt-3 h-1 rounded-full bg-stone">
                  <div
                    className="h-full rounded-full bg-brass transition-[width] duration-500"
                    style={{ width: `${phase.preview.ready.length ? (phase.results.length / phase.preview.ready.length) * 100 : 100}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 border-y border-hairline text-center">
                {[
                  ["Created", created.length],
                  ["Failed", failed.length + phase.preview.invalid.length],
                  ["Skipped", phase.preview.duplicates.length],
                ].map(([label, n]) => (
                  <div key={label} className="border-hairline px-3 py-5 [&+&]:border-l">
                    <p className="font-sans text-3xl font-light">{n}</p>
                    <p className="mt-1 font-display text-[9px] uppercase tracking-[0.26em] text-taupe">{label}</p>
                  </div>
                ))}
              </div>
              {phase.step === "done" && phase.fatal && (
                <p role="alert" className="text-sm text-cognac">
                  {phase.fatal}
                </p>
              )}
              {created.length > 0 && (
                <div>
                  <SectionTitle>Created</SectionTitle>
                  <ul className="mt-3 max-h-40 divide-y divide-hairline overflow-y-auto border-y border-hairline text-sm" data-lenis-prevent>
                    {created.map(
                      (r) =>
                        r.status === "created" && (
                          <li key={r.row} className="flex items-center justify-between gap-4 py-2">
                            <span className="min-w-0 truncate">
                              <span className="mr-3 font-display text-[10px] tracking-[0.18em] text-taupe">Row {r.row}</span>
                              {r.name}
                            </span>
                            <span className="shrink-0 font-display text-[10px] tracking-[0.12em] text-taupe">
                              {r.sku} · {r.isActive ? "live" : "draft"}
                            </span>
                          </li>
                        ),
                    )}
                  </ul>
                </div>
              )}
              <IssueList title="Failed" items={[...phase.preview.invalid, ...failed].sort((a, b) => a.row - b.row)} tone="fail" />
              <IssueList title="Skipped — already in the catalogue" items={phase.preview.duplicates} tone="skip" />
              {phase.step === "done" && (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      reset();
                    }}
                    className={btnInk}
                  >
                    Done
                  </button>
                  <button type="button" onClick={reset} className={btnLine}>
                    Import another file
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </Overlay>
    </>
  );
}
