"use client";

import { AnimatePresence, motion, type TargetAndTransition } from "framer-motion";
import { useLenis } from "lenis/react";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Variant = "right" | "center" | "top" | "full";

const PANEL: Record<
  Variant,
  { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition; className: string }
> = {
  right: {
    initial: { x: "100%" },
    animate: { x: 0 },
    exit: { x: "100%" },
    className: "ml-auto flex h-full w-full max-w-[460px] flex-col border-l border-hairline",
  },
  center: {
    initial: { opacity: 0, y: 30, scale: 0.98 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 20, scale: 0.98 },
    className:
      "m-auto max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto border border-hairline",
  },
  top: {
    initial: { y: "-100%" },
    animate: { y: 0 },
    exit: { y: "-100%" },
    className: "mb-auto max-h-[100svh] w-full overflow-y-auto border-b border-hairline",
  },
  full: {
    initial: { clipPath: "inset(0 0 100% 0)" },
    animate: { clipPath: "inset(0 0 0% 0)" },
    exit: { clipPath: "inset(0 0 100% 0)" },
    className: "h-full w-full overflow-y-auto",
  },
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible overlay: portal, Esc to close, focus trap + restore,
 * scroll lock (pauses Lenis), animated enter/exit.
 */
export default function Overlay({
  open,
  onClose,
  label,
  variant = "center",
  children,
  showClose = true,
  panelClassName = "",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  variant?: Variant;
  children: ReactNode;
  showClose?: boolean;
  panelClassName?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const lenis = useLenis();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const t = window.setTimeout(() => {
      const first =
        panel.current?.querySelector<HTMLElement>("[data-autofocus]") ??
        panel.current?.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus();
    }, 80);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null,
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      lenis?.start();
      previous?.focus?.();
    };
  }, [open, onClose, lenis]);

  if (typeof document === "undefined") return null;
  const v = PANEL[variant];

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex" role="presentation">
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-ink/25 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            data-lenis-prevent
            initial={v.initial}
            animate={v.animate}
            exit={v.exit}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 bg-cream text-ink shadow-float ${v.className} ${panelClassName}`}
          >
            {showClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="absolute right-4 top-4 z-20 grid size-10 place-items-center rounded-full border border-ink/20 bg-cream/85 text-ink/70 backdrop-blur transition-colors hover:border-cognac hover:text-cognac"
              >
                <X className="size-4" strokeWidth={1.25} />
              </button>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
