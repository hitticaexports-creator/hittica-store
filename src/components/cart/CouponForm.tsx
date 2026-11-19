"use client";

import { Tag } from "lucide-react";
import { useState, type FormEvent } from "react";
import { cart, type AppliedCoupon } from "@/lib/client/cart";

/** Promo-code field shared by the bag drawer and checkout. `subtotal` is USD cents. */
export default function CouponForm({ coupon, subtotal }: { coupon: AppliedCoupon | null; subtotal: number }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setState({ busy: true, error: null });
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState({ busy: false, error: data.error ?? "Invalid code" });
        return;
      }
      cart.applyCoupon(data.coupon);
      setCode("");
      setState({ busy: false, error: null });
    } catch {
      setState({ busy: false, error: "Could not reach the server. Try again." });
    }
  }

  if (coupon) {
    return (
      <div className="flex items-center justify-between border border-cognac/30 px-4 py-3 text-xs">
        <span className="flex items-center gap-2 text-cognac">
          <Tag className="size-3.5" strokeWidth={1.25} />
          {coupon.code} · {coupon.description ?? "applied"}
        </span>
        <button type="button" onClick={() => cart.applyCoupon(null)} className="text-taupe underline underline-offset-4 hover:text-cognac">
          Remove
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="coupon" className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
        Promo code
      </label>
      <div className="mt-2 flex border-b border-ink/20 focus-within:border-cognac">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="HITTICA10"
          autoComplete="off"
          className="flex-1 bg-transparent py-2.5 text-sm uppercase tracking-[0.15em] placeholder:text-taupe/70 focus:outline-none"
          aria-describedby={state.error ? "coupon-error" : undefined}
        />
        <button
          type="submit"
          disabled={state.busy || !code.trim()}
          className="font-display text-[10px] uppercase tracking-[0.3em] text-ink hover:text-cognac disabled:text-taupe/70"
        >
          {state.busy ? "Checking…" : "Apply"}
        </button>
      </div>
      {state.error && (
        <p id="coupon-error" role="alert" className="mt-2 text-xs text-cognac">
          {state.error}
        </p>
      )}
    </form>
  );
}
