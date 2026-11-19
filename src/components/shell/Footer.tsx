"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CATEGORIES } from "@/lib/categories";

export default function Footer() {
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-bone/10 bg-obsidian">
      <div className="mx-auto max-w-[1500px] px-5 pb-10 pt-20 md:px-10">
        <div className="grid gap-16 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="font-display text-[11px] uppercase tracking-[0.4em] text-gold">The Hittica letter</p>
            <h2 className="mt-6 max-w-xl font-serif text-[clamp(2.2rem,4.5vw,3.75rem)] font-light leading-[1.02]">
              New pieces, workshop notes and the occasional <em className="text-cognac">private sale.</em>
            </h2>
            <Newsletter />
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <FooterCol title="Shop">
              <FooterLink href="/shop">All pieces</FooterLink>
              {CATEGORIES.map((c) => (
                <FooterLink key={c.key} href={`/shop/${c.slug}`}>
                  {c.long}
                </FooterLink>
              ))}
            </FooterCol>
            <FooterCol title="Client care">
              <FooterLink href="/account">Your account</FooterLink>
              <FooterLink href="/account/orders">Order tracking</FooterLink>
              <FooterLink href="/account/support">Contact the atelier</FooterLink>
              <FooterLink href="/#craft">Lifetime warranty</FooterLink>
            </FooterCol>
            <FooterCol title="House">
              <FooterLink href="/#craft">Craftsmanship</FooterLink>
              <FooterLink href="/shop?sort=newest">New arrivals</FooterLink>
              <FooterLink href="/login">Sign in</FooterLink>
              <FooterLink href="/register">Create account</FooterLink>
            </FooterCol>
          </div>
        </div>

        <p
          aria-hidden
          className="pointer-events-none mt-24 select-none text-center font-serif text-[clamp(5rem,22vw,20rem)] font-light italic leading-[0.8] tracking-[-0.03em] text-bone/[0.06]"
        >
          Hittica
        </p>

        <div className="mt-10 flex flex-col gap-4 border-t border-bone/10 pt-6 font-display text-[10px] uppercase tracking-[0.3em] text-bone/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© Hittica Atelier · Est. 2026</p>
          <p>Full-grain · Handcrafted · Made to last</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-display text-[10px] uppercase tracking-[0.35em] text-bone/40">{title}</h3>
      <ul className="mt-5 space-y-3">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="text-sm text-bone/70 transition-colors hover:text-gold">
        {children}
      </Link>
    </li>
  );
}

function Newsletter() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState("busy");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setState("done");
      setMessage("You're on the list. Welcome to the atelier.");
      setEmail("");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <form onSubmit={submit} className="mt-10 max-w-lg">
      <label htmlFor="newsletter-email" className="sr-only">
        Email address
      </label>
      <div className="flex items-center border-b border-bone/25 focus-within:border-gold">
        <input
          id="newsletter-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address"
          autoComplete="email"
          className="flex-1 bg-transparent py-4 text-base text-bone placeholder:text-bone/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={state === "busy"}
          aria-label="Subscribe"
          className="group grid size-12 place-items-center text-bone transition-colors hover:text-gold"
        >
          <ArrowRight className="size-5 transition-transform duration-500 group-hover:translate-x-1" strokeWidth={1} />
        </button>
      </div>
      <p
        role="status"
        className={`mt-3 min-h-5 text-xs ${state === "error" ? "text-cognac" : "text-gold"}`}
      >
        {message}
      </p>
    </form>
  );
}
