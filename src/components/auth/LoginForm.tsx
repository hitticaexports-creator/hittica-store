"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { btnPrimary, inputBase } from "@/components/ui/atoms";

/** Only allow same-site relative redirects. */
export function safeCallback(raw: string | null, fallback = "/account") {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const adminOnly = params.get("reason") === "admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("error") === "CredentialsSignin" ? "Email or password is incorrect." : null,
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", { email, password, redirect: false });
    if (!res || res.error) {
      setBusy(false);
      setError("Email or password is incorrect.");
      return;
    }
    router.replace(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {adminOnly && (
        <p role="status" className="border-l border-brass pl-4 text-sm text-ink/80">
          The atelier office is reserved for administrators. Sign in with an admin account to continue.
        </p>
      )}
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputBase}
        />
      </label>
      <label className="block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Password</span>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputBase}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-cognac">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-sm text-taupe">
        New to Hittica?{" "}
        <Link
          href={`/register${callbackUrl !== "/account" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`}
          className="text-cognac underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
