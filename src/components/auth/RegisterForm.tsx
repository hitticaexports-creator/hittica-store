"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { btnPrimary, inputBase } from "@/components/ui/atoms";
import { safeCallback } from "@/components/auth/LoginForm";

export default function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const login = await signIn("credentials", { email: form.email, password: form.password, redirect: false });
      if (!login || login.error) throw new Error("Account created — please sign in.");
      router.replace(callbackUrl);
      router.refresh();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Could not create account");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Full name</span>
        <input required autoComplete="name" value={form.name} onChange={set("name")} className={inputBase} />
      </label>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Email</span>
        <input type="email" required autoComplete="email" value={form.email} onChange={set("email")} className={inputBase} />
      </label>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Password</span>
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
        <span id="pw-hint" className="mt-2 block text-xs text-bone/35">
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
      <p className="text-sm text-bone/55">
        Already a client?{" "}
        <Link href="/login" className="text-gold underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
