"use server";

import { PortalError } from "@/lib/portal/core";
import { acceptInvite } from "@/lib/portal/ventures";
import type { Result } from "@/lib/portal/actions";

/** Unauthenticated by design: the opaque invitation token is the credential (single-use, expiring, revocable). */
export async function acceptInviteAction(token: string, name: string, password: string): Promise<Result> {
  try {
    await acceptInvite(token, name, password);
    return { ok: true };
  } catch (e) {
    if (e instanceof PortalError) return { ok: false, error: e.message };
    console.error("[portal] accept", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
