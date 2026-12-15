"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import OtpCodeStep, { requestOtp } from "@/components/auth/OtpCodeStep";
import { btnPrimary, inputBase } from "@/components/ui/atoms";
import { CATALOGUE_PREPARATION } from "@/lib/catalogue-access";

/** Only allow same-site relative redirects. */
export function safeCallback(raw: string | null, fallback = "/account") {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}

type Mode = "code" | "password";

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const adminOnly = params.get("reason") === "admin";
  const catalogueLogin = callbackUrl.split("?", 1)[0] === CATALOGUE_PREPARATION;
  const [mode, setMode] = useState<Mode>(adminOnly || catalogueLogin ? "password" : "code");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState<{ resendIn: number; purpose: "LOGIN" | "VERIFY"; error: string | null } | null>(null);
  const [error, setError] = useState<string | null>(
    params.get("error") === "CredentialsSignin" ? "Email or password is incorrect." : null,
  );

  const done = () => {
    router.replace(callbackUrl);
    router.refresh();
  };

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", { email, password, redirect: false });
    if (res?.error === "EMAIL_NOT_VERIFIED") {
      // Correct password, but the email was never confirmed: verify it with a code now.
      const r = await requestOtp(email.trim(), "VERIFY");
      setBusy(false);
      setMode("code");
      setCodeSent({ resendIn: r.ok ? r.resendIn : (r.retryAfter ?? 0), purpose: "VERIFY", error: r.ok ? null : r.error });
      return;
    }
    if (!res || res.error) {
      setBusy(false);
      setError("Email or password is incorrect.");
      return;
    }
    done();
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await requestOtp(email.trim(), "LOGIN");
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setCodeSent({ resendIn: r.resendIn, purpose: "LOGIN", error: null });
  }

  const tabs = (
    <div className="grid grid-cols-2 border border-hairline" role="tablist" aria-label="Sign-in method">
      {(
        [
          ["code", "Email code"],
          ["password", "Password"],
        ] as const
      ).map(([m, l]) => (
        <button
          key={m}
          type="button"
          role="tab"
          aria-selected={mode === m}
          onClick={() => {
            setMode(m);
            setError(null);
            setCodeSent(null);
          }}
          className={`py-3 font-display text-[10px] uppercase tracking-[0.28em] transition-colors ${
            mode === m ? "bg-ink text-canvas" : "text-taupe hover:text-ink"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-8">
      {(adminOnly || catalogueLogin) && (
        <p role="status" className="border-l border-brass pl-4 text-sm text-ink/80">
          {catalogueLogin ? "Sign in with your Hittica staff or administrator account to prepare listings."
            : "The atelier office is reserved for administrators. Sign in with an admin account to continue."}
        </p>
      )}
      {tabs}

      {mode === "code" && codeSent ? (
        <OtpCodeStep
          email={email.trim().toLowerCase()}
          purpose={codeSent.purpose}
          initialResendIn={codeSent.resendIn}
          initialError={codeSent.error}
          intro={codeSent.purpose === "VERIFY" ? "Please confirm your email to activate your account." : undefined}
          onSignedIn={done}
          onChangeEmail={() => setCodeSent(null)}
        />
      ) : (
        <form onSubmit={mode === "code" ? sendCode : submitPassword} className="space-y-8">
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
          {mode === "password" ? (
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
          ) : (
            <p className="-mt-3 text-xs text-taupe">We&rsquo;ll email you a 6-digit code — no password needed.</p>
          )}
          {error && (
            <p role="alert" className="text-sm text-cognac">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
            {mode === "code" ? (busy ? "Sending code…" : "Email me a code") : busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}

      <p className="text-sm text-taupe">
        New to Hittica?{" "}
        <Link
          href={`/register${callbackUrl !== "/account" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`}
          className="text-cognac underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
