"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { btnInk, field, label } from "@/components/partners/styles";
import { acceptInviteAction } from "@/lib/portal/public-actions";

export default function AcceptForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    const r = await acceptInviteAction(token, String(f.get("name")), password);
    if (!r.ok) { setBusy(false); return setErr(r.error ?? "Could not accept."); }
    const s = await signIn("credentials", { email, password, redirect: false });
    setBusy(false);
    if (s?.ok) { router.push("/portal"); router.refresh(); } else router.push("/portal/login");
  }
  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5">
      <div><label className={label} htmlFor="name">Your name</label><input id="name" name="name" required minLength={2} autoComplete="name" className={field} /></div>
      <div><label className={label} htmlFor="pw">Choose a password (10+ characters)</label><input id="pw" name="password" type="password" required minLength={10} autoComplete="new-password" className={field} /></div>
      {err && <p role="alert" className="text-sm text-cognac">{err}</p>}
      <div><button type="submit" disabled={busy} className={btnInk}>{busy ? "Creating…" : "Create my portal account"}</button></div>
    </form>
  );
}
