import { notFound } from "next/navigation";

/** Anything that is not a partner page — including retail paths on a partner host — is a 404 (never a redirect). */
export default function Missing() {
  notFound();
}
