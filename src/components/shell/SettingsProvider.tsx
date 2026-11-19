"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/settings";

const SettingsContext = createContext<StoreSettings>(DEFAULT_SETTINGS);

/** Admin-editable store settings (announcement, free-shipping threshold, rates). */
export default function SettingsProvider({ settings, children }: { settings: StoreSettings; children: ReactNode }) {
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export function useStoreSettings() {
  return useContext(SettingsContext);
}
