"use client";

import { useRouter } from "next/navigation";
import { Check, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { btnInk, btnLine, SectionTitle } from "@/components/admin/ui";

type Issue = { row: number; name: string; reason: string };
type ReadyRow = {
  row: number;
  title: string;
  reference: string;
  category: string;
  subcategory: string | null;
  summary: string;
  highlights: number;
  specifications: number;
  customization: number;
  imagePreview: string;
};
type Preview = { ready: ReadyRow[]; invalid: Issue[]; duplicates: Issue[] };
type Result =
  | { row: number; title: string; status: "created"; id: string; reference: string }
  | { row: number; title: string; status: "failed"; reason: string };
type Summary = { created: number; failed: number; invalid: Issue[]; duplicates: Issue[]; results: Result[] };

type Phase =
  | { step: "pick" }
  | { step: "checking" }
  | { step: "preview"; preview: Preview }
  | { step: "importing"; preview: Preview }
  | { step: "done"; summary: Summary };

function Issues({ title, items }: { title: string; items: Issue[] }) {
  if (!items.length) return null;
  return (
    <div>
      <SectionTitle>{title} · {items.length}</SectionTitle>
      <ul className="mt-3 divide-y divide-hairline border-y border-hairline text-sm">
        {items.map((i) => (
          <li key={`${i.row}-${i.reason}`} className="flex gap-4 py-2.5">
            <span className="w-14 shrink-0 font-display text-[10px] tracking-[0.18em] text-cognac">Row {i.row}</span>
            <span className="min-w-0"><span className="block truncate text-ink">{i.name}</span><span className="block text-xs text-taupe">{i.reason}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Preview → draft import for the staff tool's B2B ZIP. Nothing is published here. */
export default function B2BImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: "pick" });
  const [error, setError] = useState("");

  async function post(mode: "preview" | "import", f: File) {
    const body = new FormData();
    body.set("file", f);
    const res = await fetch(`/api/admin/b2b/import?mode=${mode}`, { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
    return data;
  }

  async function check(f: File) {
    setFile(f);
    setError("");
    setPhase({ step: "checking" });
    try {
      setPhase({ step: "preview", preview: (await post("preview", f)) as Preview });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that ZIP.");
      setPhase({ step: "pick" });
    }
  }

  async function run() {
    if (!file || phase.step !== "preview") return;
    const { preview } = phase;
    setError("");
    setPhase({ step: "importing", preview });
    try {
      const summary = (await post("import", file)) as Summary;
      setPhase({ step: "done", summary });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
      setPhase({ step: "preview", preview });
    }
  }

  function reset() {
    setFile(null);
    setError("");
    setPhase({ step: "pick" });
    if (input.current) input.current.value = "";
  }

  return (
    <section aria-labelledby="b2b-import" className="border border-hairline bg-cream p-6 md:p-8">
      <SectionTitle>
        <span id="b2b-import">Import B2B drafts</span>
      </SectionTitle>
      <p className="mt-2 max-w-2xl text-sm text-taupe">
        Upload <code className="font-sans text-ink">hittica-b2b-catalogue.zip</code> from Hittica Listing Preparation (1–5 listings, up to 20 MiB). Preview checks everything and saves nothing. Import creates <strong className="font-semibold text-ink">drafts only</strong> — you publish each one yourself.
      </p>

      {error && <p role="alert" className="mt-5 border border-cognac/40 bg-canvas px-4 py-3 text-sm text-cognac">{error}</p>}

      {(phase.step === "pick" || phase.step === "checking") && (
        <div className="mt-6">
          <input ref={input} type="file" accept=".zip,application/zip" aria-label="B2B catalogue ZIP" className="sr-only" onChange={(e) => e.target.files?.[0] && check(e.target.files[0])} />
          <button type="button" className={btnLine} disabled={phase.step === "checking"} onClick={() => input.current?.click()}>
            {phase.step === "checking" ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} /> : <Upload className="size-3.5" strokeWidth={1.5} />}
            {phase.step === "checking" ? "Checking…" : "Choose B2B ZIP"}
          </button>
        </div>
      )}

      {(phase.step === "preview" || phase.step === "importing") && (
        <div className="mt-6 space-y-8">
          <p className="text-sm">
            <strong className="font-semibold">{phase.preview.ready.length}</strong> ready · {phase.preview.invalid.length} invalid · {phase.preview.duplicates.length} already imported
            <span className="text-taupe"> — {file?.name}</span>
          </p>
          {phase.preview.ready.length > 0 && (
            <ul className="grid gap-5 md:grid-cols-2">
              {phase.preview.ready.map((r) => (
                <li key={r.reference} className="flex gap-4 border border-hairline bg-canvas p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.imagePreview} alt={r.title} className="h-32 w-24 shrink-0 bg-stone object-contain" />
                  <div className="min-w-0 text-sm">
                    <p className="font-display text-[9px] uppercase tracking-[0.26em] text-cognac">{[r.category, r.subcategory].filter(Boolean).join(" · ")}</p>
                    <p className="mt-1 font-serif text-xl leading-tight">{r.title}</p>
                    <p className="text-xs text-taupe">{r.reference}</p>
                    <p className="mt-2 line-clamp-2 text-xs text-taupe">{r.summary}</p>
                    <p className="mt-2 text-[11px] text-taupe">{r.highlights} highlights · {r.specifications} specs · {r.customization} options</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Issues title="Invalid" items={phase.preview.invalid} />
          <Issues title="Already imported" items={phase.preview.duplicates} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btnInk} disabled={!phase.preview.ready.length || phase.step === "importing"} onClick={run}>
              {phase.step === "importing" && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />}
              Import {phase.preview.ready.length} as draft{phase.preview.ready.length === 1 ? "" : "s"}
            </button>
            <button type="button" className={btnLine} disabled={phase.step === "importing"} onClick={reset}>Cancel</button>
          </div>
        </div>
      )}

      {phase.step === "done" && (
        <div className="mt-6 space-y-6" role="status">
          <p className="flex items-center gap-2 text-sm"><Check className="size-4 text-cognac" strokeWidth={1.5} />
            Created {phase.summary.created} draft{phase.summary.created === 1 ? "" : "s"}
            {phase.summary.failed ? ` · ${phase.summary.failed} failed` : ""}
            {phase.summary.duplicates.length ? ` · ${phase.summary.duplicates.length} skipped as already imported` : ""}.
            Drafts are not public until you publish them.
          </p>
          {phase.summary.results.filter((r) => r.status === "failed").map((r) => (
            <p key={r.row} className="text-sm text-cognac">Row {r.row} — {r.title}: {r.status === "failed" ? r.reason : ""}</p>
          ))}
          <button type="button" className={btnLine} onClick={reset}>Import another ZIP</button>
        </div>
      )}
    </section>
  );
}
