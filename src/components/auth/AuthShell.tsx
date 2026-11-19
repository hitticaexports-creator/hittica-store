import Link from "next/link";
import type { ReactNode } from "react";
import { LeatherGrain } from "@/components/ui/atoms";

/** Split editorial layout shared by /login and /register. */
export default function AuthShell({
  eyebrow,
  title,
  italic,
  quote,
  children,
}: {
  eyebrow: string;
  title: string;
  italic: string;
  quote: string;
  children: ReactNode;
}) {
  return (
    <main id="main" className="grid flex-1 lg:min-h-[100svh] lg:grid-cols-2">
      <section aria-hidden className="relative hidden overflow-hidden border-r border-hairline bg-stone lg:block">
        <LeatherGrain id="auth-grain" tone="#B89352" className="absolute inset-0 h-full w-full opacity-30 mix-blend-multiply" />
        <div className="absolute inset-0 bg-gradient-to-b from-stone/0 via-stone/40 to-stone" />
        <div className="absolute inset-0 flex flex-col justify-end p-14">
          <p className="font-serif text-[clamp(3rem,5vw,5rem)] font-light italic leading-[0.95] text-ink">“{quote}”</p>
          <p className="mt-6 font-display text-[10px] uppercase tracking-[0.4em] text-cognac">— The Hittica atelier</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 pb-20 pt-32 md:px-10">
        <div className="w-full max-w-md">
          <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">{eyebrow}</p>
          <h1 className="mt-5 font-serif text-[clamp(3rem,6vw,4.5rem)] font-light leading-[0.9]">
            {title} <em className="text-cognac">{italic}</em>
          </h1>
          <div className="mt-12">{children}</div>
          <p className="mt-12 text-xs text-taupe">
            By continuing you agree to our terms of sale. <Link href="/" className="underline underline-offset-4 hover:text-cognac">Return to the store</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
