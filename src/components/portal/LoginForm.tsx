"use client";

import { getSession, signIn, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { btnInk, field, label } from "@/components/partners/styles";

export default function LoginForm() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget);
    const res = await signIn("credentials", { email: String(f.get("email")), password: String(f.get("password")), redirect: false });
    setBusy(false);
    if (!res?.ok || res.error) return setErr("That email and password don't match a founder account.");
    // Founder accounts only: a retail account that signs in here must not be left half signed in on this host.
    if ((await getSession())?.user?.role !== "FOUNDER") { await signOut({ redirect: false }); return setErr("That email and password don't match a founder account."); }
    router.push("/portal"); router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5">
      <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" className={field} /></div>
      <div><label className={label} htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className={field} /></div>
      {err && <p role="alert" className="text-sm text-cognac">{err}</p>}
      <div><button type="submit" disabled={busy} className={btnInk}>{busy ? "Signing in…" : "Sign in"}</button></div>
    </form>
  );
}
