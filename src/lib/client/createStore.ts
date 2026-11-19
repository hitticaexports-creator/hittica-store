"use client";

import { useSyncExternalStore } from "react";

/**
 * Minimal external store with optional localStorage persistence and
 * cross-tab sync. Server snapshot is always the initial state, so SSR and
 * hydration match; persisted state is applied right after hydration.
 */
export function createStore<T>(initial: T, persistKey?: string) {
  let state = initial;
  let hydrated = false;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());

  function load() {
    if (hydrated || !persistKey || typeof window === "undefined") return;
    hydrated = true;
    try {
      const raw = window.localStorage.getItem(persistKey);
      if (raw) state = { ...initial, ...JSON.parse(raw) };
    } catch {
      /* storage unavailable or corrupt — keep defaults */
    }
    window.addEventListener("storage", (e) => {
      if (e.key !== persistKey || !e.newValue) return;
      try {
        state = { ...initial, ...JSON.parse(e.newValue) };
        emit();
      } catch {
        /* ignore */
      }
    });
  }

  function get() {
    load();
    return state;
  }

  function set(next: T | ((prev: T) => T)) {
    load();
    state = typeof next === "function" ? (next as (p: T) => T)(state) : next;
    if (persistKey) {
      try {
        window.localStorage.setItem(persistKey, JSON.stringify(state));
      } catch {
        /* quota / private mode */
      }
    }
    emit();
  }

  function subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  }

  function useStore<S>(selector: (s: T) => S): S {
    return useSyncExternalStore(
      subscribe,
      () => selector(get()),
      () => selector(initial),
    );
  }

  return { get, set, subscribe, useStore };
}
