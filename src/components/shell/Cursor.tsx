"use client";

import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import { useEffect, useState, useSyncExternalStore } from "react";

type Mode = "default" | "link" | "view" | "text";

const QUERY = "(pointer: fine) and (prefers-reduced-motion: no-preference)";

function useFinePointer() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/**
 * Custom cursor: a precise dot plus a trailing ring that grows over links
 * and buttons, and expands with a label over [data-cursor="view"] (products).
 * Only active on fine pointers without reduced-motion.
 */
export default function Cursor() {
  const enabled = useFinePointer();
  const [mode, setMode] = useState<Mode>("default");
  const [label, setLabel] = useState("View");
  const [pressed, setPressed] = useState(false);
  const [visible, setVisible] = useState(false);

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 260, damping: 28, mass: 0.5 });
  const ry = useSpring(y, { stiffness: 260, damping: 28, mass: 0.5 });

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("has-custom-cursor");

    let last = { x: -1, y: -1 };

    // Content moves under a still pointer while scrolling, so re-check then too.
    const onScroll = () => {
      if (last.x < 0) return;
      classify(document.elementFromPoint(last.x, last.y));
    };

    const move = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      last = { x: e.clientX, y: e.clientY };
      setVisible(true);
      classify(e.target instanceof Element ? e.target : null);
    };

    const classify = (target: Element | null) => {
      const el = target?.closest(
        "[data-cursor], a, button, [role='button'], input, textarea, select, label",
      );
      if (!el) return setMode("default");
      if (el.getAttribute("data-cursor") === "view") {
        setLabel(el.getAttribute("data-cursor-label") ?? "View");
        return setMode("view");
      }
      if (
        el.matches(
          "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=submit]), textarea",
        )
      ) {
        return setMode("text");
      }
      setMode("link");
    };
    const down = () => setPressed(true);
    const up = () => setPressed(false);
    const leave = () => setVisible(false);

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      document.documentElement.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  const size = mode === "view" ? 92 : mode === "link" ? 54 : mode === "text" ? 4 : 34;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[100]">
      <motion.div
        className="absolute left-0 top-0 grid place-items-center rounded-full border"
        style={{ x: rx, y: ry, translateX: "-50%", translateY: "-50%" }}
        initial={false}
        animate={{
          width: size,
          height: size,
          opacity: visible ? 1 : 0,
          scale: pressed ? 0.85 : 1,
          backgroundColor: mode === "view" ? "rgba(197,160,89,0.94)" : "rgba(197,160,89,0)",
          borderColor: mode === "text" ? "rgba(197,160,89,0)" : "rgba(197,160,89,0.7)",
        }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
      >
        <AnimatePresence>
          {mode === "view" && (
            <motion.span
              key="label"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              className="font-display text-[10px] uppercase tracking-[0.25em] text-obsidian"
            >
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
      <motion.div
        className="absolute left-0 top-0 size-1.5 rounded-full bg-bone mix-blend-difference"
        style={{ x, y, translateX: "-50%", translateY: "-50%" }}
        animate={{ opacity: visible && mode !== "view" ? 1 : 0 }}
      />
    </div>
  );
}
