"use client";

import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";

export default function SignOutButton({ to }: { to: string }) {
  const router = useRouter();
  return <button type="button" onClick={async () => { await signOut({ redirect: false }); router.push(to); router.refresh(); }} className="font-display text-[10px] uppercase tracking-[0.22em] text-taupe hover:text-cognac">Sign out</button>;
}
