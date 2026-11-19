"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStoreSettings } from "@/components/shell/SettingsProvider";

/** Admin-editable announcement strip; folds away once the page scrolls. */
export default function AnnouncementBar({ collapsed }: { collapsed: boolean }) {
  const { announcement } = useStoreSettings();
  if (!announcement.enabled || !announcement.text.trim()) return null;

  const body = (
    <>
      <span className="truncate">{announcement.text}</span>
      {announcement.href && <ArrowRight className="size-3 shrink-0 text-cognac" strokeWidth={1.5} />}
    </>
  );
  const cls =
    "mx-auto flex h-8 max-w-[1500px] items-center justify-center gap-2 px-5 font-display text-[10px] uppercase tracking-[0.28em] text-ink/80 md:px-10";

  return (
    <div
      className={`grid overflow-hidden border-b border-hairline bg-stone/80 transition-[grid-template-rows,border-color] duration-500 ${
        collapsed ? "grid-rows-[0fr] border-transparent" : "grid-rows-[1fr]"
      }`}
      aria-hidden={collapsed || undefined}
    >
      <div className="min-h-0">
        {announcement.href ? (
          <Link href={announcement.href} tabIndex={collapsed ? -1 : undefined} className={`${cls} transition-colors hover:text-cognac`}>
            {body}
          </Link>
        ) : (
          <p className={cls}>{body}</p>
        )}
      </div>
    </div>
  );
}
