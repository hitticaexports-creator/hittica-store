import { Suspense, type ReactNode } from "react";
import PortalNav from "@/components/portal/PortalNav";
import { currentActor } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";
import { wrap } from "@/components/partners/styles";

/** Gated founder portal shell. Pages below call requirePortal(); nothing here reads the session. */
async function Nav() {
  const a = await currentActor();
  const m = a ? await prisma.ventureMember.findFirst({ where: { userId: a.id }, select: { venture: { select: { accessState: true } } } }) : null;
  return <PortalNav limited={m?.venture.accessState !== "ACTIVE"} />;
}

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${wrap} pb-20 pt-8 md:pt-12`}>
      <Suspense fallback={<PortalNav limited />}><Nav /></Suspense>
      <div className="mt-8 grid gap-6">
        <Suspense fallback={<div className="min-h-[50svh]" />}>{children}</Suspense>
      </div>
    </div>
  );
}
