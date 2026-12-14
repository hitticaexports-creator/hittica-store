import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * Partner-site link. Partner URLs are always clean (/founders): the partner host serves them directly
 * and the proxy rewrites them internally. (No pathname hook here — runtime URL data would block
 * prerendering of the dynamic product route.)
 */
export default function PLink(props: ComponentProps<typeof Link> & { href: string }) {
  return <Link {...props} />;
}
