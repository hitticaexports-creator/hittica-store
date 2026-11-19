"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { btnPrimary, inputBase } from "@/components/ui/atoms";

export default function ReviewForm({ productId, slug }: { productId: string; slug: string }) {
  const { status } = useSession();
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });

  if (status === "loading") return <div className="h-40" />;

  if (status !== "authenticated") {
    return (
      <div className="border border-hairline p-8">
        <p className="font-serif text-2xl italic">Own this piece?</p>
        <p className="mt-2 text-sm text-taupe">Sign in to share how it has worn in.</p>
        <Link
          href={`/login?callbackUrl=${encodeURIComponent(`/product/${slug}#reviews`)}`}
          className="mt-6 inline-block font-display text-[10px] uppercase tracking-[0.3em] text-cognac underline underline-offset-8"
        >
          Sign in to write a review
        </Link>
      </div>
    );
  }

  if (state.done) {
    return (
      <div className="border border-cognac/30 p-8" role="status">
        <p className="font-serif text-2xl italic text-cognac">Thank you.</p>
        <p className="mt-2 text-sm text-taupe">Your review is now part of this piece&apos;s story.</p>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) return setState((s) => ({ ...s, error: "Please choose a rating." }));
    setState({ busy: true, error: null, done: false });
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, rating, title, body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not submit review");
      setState({ busy: false, error: null, done: true });
      router.refresh();
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : "Could not submit review", done: false });
    }
  }

  return (
    <form onSubmit={submit} className="border border-hairline p-6 sm:p-8" noValidate>
      <p className="font-serif text-2xl italic">Write a review</p>
      <fieldset className="mt-6">
        <legend className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Your rating</legend>
        <div className="mt-3 flex gap-1" onPointerLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              onPointerEnter={() => setHover(n)}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              aria-pressed={rating === n}
              className="p-1"
            >
              <Star
                className={`size-6 transition-colors ${n <= (hover || rating) ? "fill-brass text-cognac" : "text-taupe/70"}`}
                strokeWidth={1}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="mt-6 block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Headline (optional)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputBase} />
      </label>
      <label className="mt-6 block">
        <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Your review</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          minLength={10}
          maxLength={2000}
          rows={4}
          className={`${inputBase} resize-none`}
          placeholder="How does it look, feel and wear?"
        />
      </label>
      {state.error && (
        <p role="alert" className="mt-4 text-xs text-cognac">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={state.busy} className={`${btnPrimary} mt-8`}>
        {state.busy ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
