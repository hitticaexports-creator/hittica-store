import "server-only";
import { requireAdmin } from "@/lib/auth";
import { actionsOf, loadWork } from "@/lib/admin/founders";

/** Sidebar badge: founders with at least one item waiting on Hittica. */
export async function needActionCount() {
  await requireAdmin();
  let n = 0;
  for (const w of (await loadWork()).values()) if (actionsOf(w) > 0) n++;
  return n;
}
