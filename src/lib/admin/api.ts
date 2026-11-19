import "server-only";
import { revalidateTag } from "next/cache";
import { adminFromRequest } from "@/lib/auth";
import { fail } from "@/lib/http";

type AdminUser = NonNullable<Awaited<ReturnType<typeof adminFromRequest>>>;

/**
 * Wraps an admin route handler: the proxy already rejects non-admins, this is
 * the authoritative server-side check.
 */
export async function withAdmin(run: (admin: AdminUser) => Promise<Response>): Promise<Response> {
  const admin = await adminFromRequest();
  if (!admin) return fail("Administrator access required.", 403);
  try {
    return await run(admin);
  } catch (err) {
    console.error("[admin]", err);
    return fail("Something went wrong. Please try again.", 500);
  }
}

/** Expire storefront caches immediately after an admin write. */
export function expireTags(...tags: string[]) {
  for (const tag of new Set(tags)) revalidateTag(tag, { expire: 0 });
}

/** "12.50" / 12.5 → 1250 cents; null for blank/invalid/negative. */
export function dollarsToCents(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export const isPrismaUnique = (err: unknown) =>
  typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
