"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import ProductImage from "@/components/ui/ProductImage";

/**
 * Multi-image manager: drag & drop / pick files → POST /api/admin/upload
 * (saved to /public/uploads/), reorder (first = cover), remove.
 */
export default function ImageUploader({ images, onChange }: { images: string[]; onChange: (next: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(list: FileList | File[]) {
    const files = [...list].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { files?: { url: string }[]; error?: string };
      if (!res.ok || !data.files) throw new Error(data.error ?? "Upload failed.");
      onChange([...images, ...data.files.map((f) => f.url)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
  };

  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {images.map((src, i) => (
          <li key={`${src}-${i}`} className="group relative">
            <div className="relative aspect-[4/5] overflow-hidden bg-stone">
              <ProductImage src={src} alt={`Image ${i + 1}`} fill sizes="200px" className="object-cover" />
              {i === 0 && (
                <span className="absolute left-2 top-2 bg-cream/90 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.24em] text-ink">
                  Cover
                </span>
              )}
              <button
                type="button"
                onClick={() => onChange(images.filter((_, k) => k !== i))}
                aria-label={`Remove image ${i + 1}`}
                className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-cream/90 text-ink/70 transition-colors hover:text-cognac"
              >
                <X className="size-3.5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier" className="p-1 text-taupe hover:text-cognac disabled:opacity-25">
                <ArrowLeft className="size-3.5" strokeWidth={1.5} />
              </button>
              <span className="truncate px-1 text-[10px] text-taupe">{src.split("/").pop()}</span>
              <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} aria-label="Move later" className="p-1 text-taupe hover:text-cognac disabled:opacity-25">
                <ArrowRight className="size-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            disabled={busy}
            className={`flex aspect-[4/5] w-full flex-col items-center justify-center gap-3 border border-dashed px-4 text-center transition-colors ${
              drag ? "border-cognac bg-stone/60" : "border-ink/25 bg-cream hover:border-cognac"
            }`}
          >
            {busy ? (
              <Loader2 className="size-5 animate-spin text-cognac" strokeWidth={1.25} />
            ) : (
              <ImagePlus className="size-5 text-cognac" strokeWidth={1.25} />
            )}
            <span className="font-display text-[9px] uppercase tracking-[0.26em] text-ink">{busy ? "Uploading…" : "Add photos"}</span>
            <span className="text-[11px] leading-snug text-taupe">Drop or click · JPEG, PNG, WebP, AVIF · 8 MB each</span>
          </button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            multiple
            hidden
            onChange={(e) => e.target.files && upload(e.target.files)}
          />
        </li>
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-sm text-cognac">
          {error}
        </p>
      )}
    </div>
  );
}
