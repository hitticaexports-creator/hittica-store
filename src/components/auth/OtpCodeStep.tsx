"use client";

import { signIn } from "next-auth/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { btnPrimary } from "@/components/ui/atoms";

export async function requestOtp(email: string, purpose: "LOGIN" | "VERIFY") {
  const res = await fetch("/api/auth/otp/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, purpose }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; retryAfter?: number; resendIn?: number };
  return res.ok
    ? ({ ok: true, resendIn: data.resendIn ?? 60 } as const)
    : ({ ok: false, error: data.error ?? "Could not send the code.", retryAfter: data.retryAfter } as const);
}

/**
 * Six-digit code entry → /api/auth/otp/verify → signIn("email-otp").
 * Calls onSignedIn once the NextAuth session exists.
 */
export default function OtpCodeStep({
  email,
  purpose,
  initialResendIn = 60,
  initialError = null,
  intro,
  onSignedIn,
  onChangeEmail,
}: {
  /** Shown when the first send failed, so the user can retry with "Resend code". */
  initialError?: string | null;
  intro?: string;
  email: string;
  purpose: "LOGIN" | "VERIFY";
  initialResendIn?: number;
  onSignedIn: () => void;
  onChangeEmail?: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(initialResendIn);
  const input = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  async function verify(value: string) {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: value, purpose }),
      });
      const data = (await res.json().catch(() => ({}))) as { ticket?: string; error?: string };
      if (!res.ok || !data.ticket) throw new Error(data.error ?? "That code didn't work.");
      const login = await signIn("email-otp", { ticket: data.ticket, redirect: false });
      if (!login || login.error) throw new Error("We couldn't sign you in. Request a new code.");
      onSignedIn();
    } catch (err) {
      setBusy(false);
      submitted.current = false;
      setCode("");
      setError(err instanceof Error ? err.message : "That code didn't work.");
      input.current?.focus();
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    const r = await requestOtp(email, purpose);
    if (r.ok) {
      setResendIn(r.resendIn);
      setNotice("A new code is on its way.");
    } else {
      setError(r.error);
      if (r.retryAfter) setResendIn(Math.min(r.retryAfter, 3600));
    }
  }

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        verify(code);
      }}
      className="space-y-7"
    >
      <p className="text-sm leading-relaxed text-taupe">
        {intro ? `${intro} ` : ""}
        {initialError ? (
          <>We couldn&rsquo;t send a code to <span className="text-ink">{email}</span> yet.</>
        ) : (
          <>
            We sent a 6-digit code to <span className="text-ink">{email}</span>. It expires in 10 minutes.
          </>
        )}
      </p>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Verification code</span>
        <input
          ref={input}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6 && !submitted.current) {
              submitted.current = true;
              verify(v);
            }
          }}
          aria-describedby="otp-help"
          className="mt-3 w-full border border-hairline bg-stone/70 py-4 text-center font-serif text-4xl tracking-[0.5em] text-ink placeholder:text-taupe/30 focus:border-cognac focus:outline-none"
          placeholder="······"
        />
        <span id="otp-help" className="sr-only">
          Six digits. The form submits automatically once all six are entered.
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-cognac">
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="text-sm text-ink">
          {notice}
        </p>
      )}
      <button type="submit" disabled={busy || code.length !== 6} className={`${btnPrimary} w-full`}>
        {busy ? "Verifying…" : purpose === "LOGIN" ? "Sign in" : "Verify & continue"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={resend} disabled={resendIn > 0} className="text-cognac underline underline-offset-4 disabled:text-taupe/70 disabled:no-underline">
          {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
        </button>
        {onChangeEmail && (
          <button type="button" onClick={onChangeEmail} className="text-taupe underline-offset-4 hover:text-ink hover:underline">
            Use a different email
          </button>
        )}
      </div>
    </form>
  );
}
