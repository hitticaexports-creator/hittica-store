"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { btnLine } from "@/components/admin/ui";
import ProductImage from "@/components/ui/ProductImage";

export const COVER_W = 640;
export const COVER_H = 850;

/**
 * Catalog Cover: the image shown for this product in the category grid (64:85).
 * Pick one of the product photos or upload a prepared 640 × 850 cover.
 * Without a cover the grid uses the first product photo.
 */
export default function CatalogCoverPicker({
  value,
  images,
  onChange,
}: {
  value: string | null;
  images: string[];
  onChange: (next: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ src: string; w: number; h: number } | null>(null);
  const shown = value ?? images[0] ?? "";
  const exact = dims && dims.src === shown ? dims.w === COVER_W && dims.h === COVER_H : null;

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("files", file);
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { files?: { url: string }[]; error?: string };
      if (!res.ok || !data.files?.[0]) throw new Error(data.error ?? "Upload failed.");
      onChange(data.files[0].url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="grid gap-6 sm:grid-cols-[180px_1fr]">
      <figure>
        <div className="relative aspect-[64/85] w-full overflow-hidden bg-stone shadow-studio">
          {shown ? (
            <ProductImage
              src={shown}
              alt="Catalog Cover preview"
              fill
              sizes="180px"
              className="object-contain"
              onLoad={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                setDims({ src: shown, w: img.naturalWidth, h: img.naturalHeight });
              }}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-xs text-taupe">No photo yet</span>
          )}
        </div>
        <figcaption className="mt-2 text-xs text-taupe">
          {value ? "Approved Catalog Cover" : "No cover — grid shows the first photo"}
          {exact === false && dims && (
            <span className="block text-cognac">
              {dims.w} × {dims.h} px — covers are prepared at {COVER_W} × {COVER_H}
            </span>
          )}
          {exact && <span className="block">{COVER_W} × {COVER_H} px</span>}
        </figcaption>
      </figure>

      <div className="min-w-0">
        {images.length > 0 && (
          <>
            <p className="text-xs text-taupe">Use a product photo as the cover:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {images.slice(0, 24).map((src) => (
                <li key={src}>
                  <button
                    type="button"
                    onClick={() => onChange(src)}
                    aria-pressed={value === src}
                    aria-label="Use this photo as the Catalog Cover"
                    className={`relative block aspect-[64/85] w-14 overflow-hidden border bg-stone ${value === src ? "border-cognac" : "border-hairline hover:border-ink/40"}`}
                  >
                    <ProductImage src={src} alt="" fill sizes="56px" className="object-contain" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className={btnLine}>
            {busy ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} /> : <ImagePlus className="size-3.5" strokeWidth={1.5} />}
            Upload cover
          </button>
          {value && (
            <button type="button" onClick={() => onChange(null)} className={btnLine}>
              <X className="size-3.5" strokeWidth={1.5} /> Remove cover
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-cognac">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-taupe">The Featured switch controls listing order; the cover only changes the grid image. Color galleries on the product page are unchanged.</p>
      </div>
    </div>
  );
}
