"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { btnInk, btnLine, btnQuiet, Field, field, Pill, SectionTitle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/client/admin";
import { B2B_CATEGORIES, b2bCategory, type B2BSpec } from "@/lib/b2b/taxonomy";

interface Initial {
  title: string;
  summary: string;
  description: string;
  category: string;
  subcategory: string;
  highlights: string[];
  customization: string[];
  specifications: B2BSpec[];
}

function Lines({ label, hint, value, onChange }: { label: string; hint: string; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <Field label={label} hint={hint}>
      <textarea
        rows={Math.min(8, Math.max(3, value.length + 1))}
        value={value.join("\n")}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        className={field}
      />
    </Field>
  );
}

/** Edit a B2B listing's public copy and control publication. */
export default function B2BEditor({ id, status, initial, reference, slug }: { id: string; status: string; initial: Initial; reference: string; slug: string }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState<"" | "save" | "publish" | "delete">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Initial>(k: K, v: Initial[K]) => setF((x) => ({ ...x, [k]: v }));
  const cat = b2bCategory(f.category);

  const clean = () => ({
    ...f,
    subcategory: f.subcategory || null,
    highlights: f.highlights.map((l) => l.trim()).filter(Boolean),
    customization: f.customization.map((l) => l.trim()).filter(Boolean),
    specifications: f.specifications.filter((s) => s.label.trim() || s.value.trim()),
  });

  async function save() {
    setBusy("save");
    setMsg(null);
    const res = await adminFetch(`/api/admin/b2b/products/${id}`, { method: "PATCH", body: clean() });
    setBusy("");
    setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
  }

  async function publication(action: "publish" | "unpublish") {
    setBusy("publish");
    setMsg(null);
    // Save first so what is published is exactly what is on screen.
    const saved = await adminFetch(`/api/admin/b2b/products/${id}`, { method: "PATCH", body: clean() });
    if (!saved.ok) {
      setBusy("");
      setMsg({ ok: false, text: saved.error });
      return;
    }
    const res = await adminFetch(`/api/admin/b2b/products/${id}`, { method: "PATCH", body: { action } });
    setBusy("");
    setMsg(res.ok ? { ok: true, text: action === "publish" ? "Published — the listing is now public." : "Unpublished — back to draft." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
  }

  async function remove() {
    setBusy("delete");
    const res = await adminFetch(`/api/admin/b2b/products/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setBusy("");
      setMsg({ ok: false, text: res.error });
      return;
    }
    router.push("/admin/b2b");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Pill status={status} />
        <span className="text-taupe">Reference <span className="text-ink">{reference}</span></span>
        {status === "PUBLISHED" && <Link href={`/b2b/product/${slug}`} className="text-cognac underline underline-offset-4" target="_blank">View live page</Link>}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Category">
          <select value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value, subcategory: "" }))} className={field}>
            {B2B_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Subcategory">
          <select value={f.subcategory} onChange={(e) => set("subcategory", e.target.value)} disabled={!cat?.subcategories.length} className={field}>
            <option value="">None</option>
            {cat?.subcategories.map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Title" hint={`${f.title.length}/120`}><input value={f.title} maxLength={120} onChange={(e) => set("title", e.target.value)} className={field} /></Field>
      <Field label="Summary" hint={`${f.summary.length}/420 — the buyer-facing opening line`}><textarea rows={3} value={f.summary} maxLength={420} onChange={(e) => set("summary", e.target.value)} className={field} /></Field>
      <Field label="Description" hint={`${f.description.length}/2800 — plain text, no prices, links or contact details`}><textarea rows={8} value={f.description} maxLength={2800} onChange={(e) => set("description", e.target.value)} className={field} /></Field>
      <div className="grid gap-5 md:grid-cols-2">
        <Lines label="Highlights" hint="One per line, up to 8." value={f.highlights} onChange={(v) => set("highlights", v)} />
        <Lines label="Customization options" hint="One per line, up to 8." value={f.customization} onChange={(v) => set("customization", v)} />
      </div>

      <div>
        <SectionTitle action={
          <button type="button" className={btnQuiet} disabled={f.specifications.length >= 20} onClick={() => set("specifications", [...f.specifications, { label: "", value: "" }])}>
            <Plus className="size-3" strokeWidth={1.5} /> Add row
          </button>
        }>Specifications</SectionTitle>
        <ul className="mt-3 space-y-2">
          {f.specifications.map((s, i) => (
            <li key={i} className="grid grid-cols-[1fr_2fr_auto] items-center gap-2">
              <input aria-label="Label" value={s.label} maxLength={60} placeholder="Label" onChange={(e) => set("specifications", f.specifications.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className={field} />
              <input aria-label="Value" value={s.value} maxLength={240} placeholder="Value" onChange={(e) => set("specifications", f.specifications.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className={field} />
              <button type="button" aria-label="Remove row" className="p-2 text-taupe hover:text-cognac" onClick={() => set("specifications", f.specifications.filter((_, j) => j !== i))}><Trash2 className="size-4" strokeWidth={1.25} /></button>
            </li>
          ))}
        </ul>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-4 border-t border-hairline bg-canvas/90 px-4 py-4 backdrop-blur-xl sm:-mx-6 sm:px-6 md:-mx-10 md:px-10">
        <p className="text-xs" aria-live="polite">{msg && <span className={msg.ok ? "text-ink" : "text-cognac"}>{msg.text}</span>}</p>
        <div className="flex flex-wrap items-center gap-3">
          {confirmDelete ? (
            <>
              <span className="text-xs text-taupe">Delete this listing and its photo?</span>
              <button type="button" className={btnLine} onClick={() => setConfirmDelete(false)}>Keep</button>
              <button type="button" className={btnInk} disabled={!!busy} onClick={remove}>{busy === "delete" && <Loader2 className="size-3.5 animate-spin" />} Delete</button>
            </>
          ) : (
            <button type="button" className={btnQuiet} onClick={() => setConfirmDelete(true)} disabled={!!busy}>Delete</button>
          )}
          <button type="button" className={btnLine} disabled={!!busy} onClick={save}>{busy === "save" && <Loader2 className="size-3.5 animate-spin" />} Save</button>
          {status === "PUBLISHED" ? (
            <button type="button" className={btnLine} disabled={!!busy} onClick={() => publication("unpublish")}>Unpublish</button>
          ) : (
            <button type="button" className={btnInk} disabled={!!busy} onClick={() => publication("publish")}>{busy === "publish" && <Loader2 className="size-3.5 animate-spin" />} Publish</button>
          )}
        </div>
      </div>
    </div>
  );
}
