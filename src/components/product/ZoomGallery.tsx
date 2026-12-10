"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Maximize2 } from "lucide-react";
import { useState, type PointerEvent } from "react";
import Overlay from "@/components/ui/Overlay";
import ProductImage from "@/components/ui/ProductImage";

const ZOOM = 2.3;

/** Hover-lens zoom on desktop, tap-to-open fullscreen pan/zoom everywhere. */
export default function ZoomGallery({ images, name }: { images: string[]; name: string }) {
  const list = images.length ? images : [""];
  const [active, setActive] = useState(0);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [zoomed, setZoomed] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  function track(e: PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin({
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
    });
  }

  return (
    <div className="flex flex-col-reverse gap-4 md:flex-row">
      {list.length > 1 && (
        <ul className="flex gap-3 md:flex-col" aria-label="Product images">
          {list.map((src, i) => (
            <li key={src + i}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === active}
                className={`relative block aspect-[64/85] w-16 overflow-hidden border transition-colors md:w-20 ${
                  i === active ? "border-cognac" : "border-hairline opacity-60 hover:opacity-100"
                }`}
              >
                <ProductImage src={src} alt="" fill sizes="80px" className="object-contain" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative flex-1">
        <button
          type="button"
          aria-label={`Open ${name} image fullscreen`}
          data-cursor="view"
          data-cursor-label="Zoom"
          onClick={() => setLightbox(true)}
          onPointerEnter={(e) => e.pointerType === "mouse" && setZoomed(true)}
          onPointerLeave={() => setZoomed(false)}
          onPointerMove={track}
          className="relative block aspect-[64/85] w-full overflow-hidden bg-stone"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={active}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            >
              <ProductImage
                src={list[active]}
                alt={`${name} — image ${active + 1}`}
                fill
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-contain transition-transform duration-300 ease-out"
                style={{
                  transformOrigin: `${origin.x}% ${origin.y}%`,
                  transform: zoomed ? `scale(${ZOOM})` : "scale(1)",
                }}
              />
            </motion.div>
          </AnimatePresence>
          <span className="pointer-events-none absolute bottom-4 right-4 grid size-10 place-items-center rounded-full bg-cream/85 text-ink/80 backdrop-blur">
            <Maximize2 className="size-4" strokeWidth={1.25} />
          </span>
        </button>
      </div>

      <Overlay open={lightbox} onClose={() => setLightbox(false)} label={`${name} images`} variant="full">
        <Lightbox images={list} start={active} name={name} />
      </Overlay>
    </div>
  );
}

function Lightbox({ images, start, name }: { images: string[]; start: number; name: string }) {
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  return (
    <div className="flex h-full flex-col">
      <div
        className="relative flex-1 overflow-hidden"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
      >
        <button
          type="button"
          aria-label={zoom ? "Zoom out" : "Zoom in"}
          onClick={() => setZoom((z) => !z)}
          className="absolute inset-0"
          style={{ cursor: zoom ? "zoom-out" : "zoom-in" }}
        >
          <ProductImage
            src={images[i]}
            alt={`${name} — image ${i + 1}`}
            fill
            sizes="100vw"
            className="object-contain transition-transform duration-500 ease-out"
            style={{ transformOrigin: `${origin.x}% ${origin.y}%`, transform: zoom ? "scale(2.5)" : "scale(1)" }}
          />
        </button>
      </div>
      {images.length > 1 && (
        <div className="flex justify-center gap-3 p-4">
          {images.map((src, n) => (
            <button
              key={src + n}
              type="button"
              onClick={() => {
                setI(n);
                setZoom(false);
              }}
              aria-label={`Image ${n + 1}`}
              className={`relative aspect-[64/85] w-14 overflow-hidden border ${n === i ? "border-cognac" : "border-hairline"}`}
            >
              <ProductImage src={src} alt="" fill sizes="56px" className="object-contain" />
            </button>
          ))}
        </div>
      )}
      <p className="pb-4 text-center font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
        Click to {zoom ? "zoom out" : "zoom in"} · Esc to close
      </p>
    </div>
  );
}
