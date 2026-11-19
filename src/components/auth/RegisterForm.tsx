"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { btnPrimary, inputBase } from "@/components/ui/atoms";
import { safeCallback } from "@/components/auth/LoginForm";
import OtpCodeStep, { requestOtp } from "@/components/auth/OtpCodeStep";

export default function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<{ resendIn: number } | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create account");
      // Verify the mailbox with an emailed code; that also signs the client in.
      const otp = await requestOtp(form.email.trim(), "VERIFY");
      if (otp.ok) {
        setBusy(false);
        setVerifying({ resendIn: otp.resendIn });
        return;
      }
      // Couldn't send a code: fall back to a password sign-in so the account is usable.
      const login = await signIn("credentials", { email: form.email, password: form.password, redirect: false });
      if (!login || login.error) throw new Error("Account created — please sign in.");
      router.replace(callbackUrl);
      router.refresh();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Could not create account");
    }
  }

  if (verifying) {
    return (
      <div className="space-y-6">
        <p className="font-display text-[10px] uppercase tracking-[0.35em] text-cognac">One last step — verify your email</p>
        <OtpCodeStep
          email={form.email.trim().toLowerCase()}
          purpose="VERIFY"
          initialResendIn={verifying.resendIn}
          onSignedIn={() => {
            router.replace(callbackUrl);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Full name</span>
        <input required autoComplete="name" value={form.name} onChange={set("name")} className={inputBase} />
      </label>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Email</span>
        <input type="email" required autoComplete="email" value={form.email} onChange={set("email")} className={inputBase} />
      </label>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Password</span>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={set("password")}
          className={inputBase}
          aria-describedby="pw-hint"
        />
        <span id="pw-hint" className="mt-2 block text-xs text-taupe/70">
          At least 8 characters, with a letter and a number.
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-cognac">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy ? "Creating account…" : "Create account"}
      </button>
      <p className="text-sm text-taupe">
        Already a client?{" "}
        <Link href="/login" className="text-cognac underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
