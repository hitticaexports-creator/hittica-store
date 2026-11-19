"use client";

/** Accessible switch: ink track when on, hairline when off. */
export default function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  compact = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={compact ? label : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-300 ${
          checked ? "border-ink bg-ink" : "border-ink/25 bg-cream"
        }`}
      >
        <span
          className={`absolute size-3.5 rounded-full transition-transform duration-300 ${
            checked ? "translate-x-[18px] bg-brass" : "translate-x-[2px] bg-ink/30"
          }`}
        />
      </button>
      {!compact && (
        <span className="min-w-0">
          <span className="block text-sm text-ink">{label}</span>
          {description && <span className="mt-0.5 block text-xs text-taupe">{description}</span>}
        </span>
      )}
    </label>
  );
}
