import "server-only";
import { sendEmail, siteUrl } from "@/lib/brevo";
import { partnersOrigin } from "@/lib/partners/site";

/*
 * Confirmation + team notifications for founder applications and RFQs.
 *
 * SAFE BY DEFAULT: nothing leaves the machine unless PARTNERS_NOTIFY_LIVE=1. Otherwise every message goes to the
 * dry-run sink (in memory, plus one log line naming the kind and a masked recipient, never the body). Submissions
 * flagged isTest never go live even with the flag on. Delivery reuses the existing Brevo sender (API -> SMTP), which
 * never throws, so a failed notification can never fail a submission.
 *
 * Env: PARTNERS_NOTIFY_LIVE (1 = really send), PARTNERS_TEAM_EMAIL (team inbox; no team mail without it).
 */

export type Notice = { kind: "founder-confirmation" | "founder-team" | "rfq-confirmation" | "rfq-team" | "portal-invite" | "status-link"; to: string; subject: string; text: string; html: string };
export type NotifyOutcome = "sent" | "dry-run" | "failed";

const sink: (Notice & { at: Date })[] = [];
/** Dry-run sink: tests and staging read what *would* have been sent. */
export const dryRunSink = () => sink;
export const notifyLive = () => process.env.PARTNERS_NOTIFY_LIVE === "1";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mask = (e: string) => e.replace(/^(.).*(@.*)$/, "$1***$2");
const wrap = (title: string, lines: string[]) =>
  `<!doctype html><html><body style="margin:0;background:#F7F5F0;font-family:Georgia,serif;color:#1A1817"><div style="max-width:560px;margin:0 auto;padding:32px"><div style="background:#FAF9F6;border:1px solid #DFDAD2;padding:32px"><p style="font:11px sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#6B655E;margin:0">Hittica Partners</p><h1 style="font-weight:300;font-size:28px;margin:12px 0 18px">${esc(title)}</h1>${lines.map((l) => `<p style="margin:0 0 12px;line-height:1.6">${esc(l)}</p>`).join("")}</div></div></body></html>`;

async function deliver(n: Notice, test: boolean): Promise<NotifyOutcome> {
  if (!notifyLive() || test) {
    sink.push({ ...n, at: new Date() });
    if (sink.length > 200) sink.shift();
    console.info(`[partners-notify] dry-run ${n.kind} -> ${mask(n.to)}${test ? " (test submission)" : ""}`);
    return "dry-run";
  }
  const r = await sendEmail({ to: { email: n.to }, subject: n.subject, html: n.html, text: n.text, tags: ["partners", n.kind] });
  return r.ok ? "sent" : "failed";
}

export async function notifyFounderApplication(a: { reference: string; fullName: string; email: string; brandName: string | null; track: string; isTest: boolean }): Promise<NotifyOutcome[]> {
  const first = a.fullName.split(" ")[0] || "there";
  const lines = [`Hello ${first}, thank you for applying to Founders Studio.`, `Your reference is ${a.reference}. We read every application and will write to you about a discovery call. Applying is free and commits you to nothing.`];
  const out = [await deliver({ kind: "founder-confirmation", to: a.email, subject: `We received your application ${a.reference}`, text: lines.join("\n\n"), html: wrap("We received your application", lines) }, a.isTest)];
  const team = process.env.PARTNERS_TEAM_EMAIL?.trim();
  if (team) {
    const t = [`New founder application ${a.reference}: ${a.brandName || a.fullName}, track ${a.track}.`, `Open the queue: ${siteUrl("/admin/partners")}`];
    out.push(await deliver({ kind: "founder-team", to: team, subject: `Founder application ${a.reference}`, text: t.join("\n\n"), html: wrap("New founder application", t) }, a.isTest));
  }
  return out;
}

export async function notifyRfq(r: { reference: string; contactName: string; email: string; company: string; lineCount: number; isGeneral: boolean; isTest: boolean }): Promise<NotifyOutcome[]> {
  const first = r.contactName.split(" ")[0] || "there";
  const lines = [`Hello ${first}, thank you for your request for quote.`, `Your reference is ${r.reference}. We will reply with pricing and lead times; nothing has been charged and no order has been placed.`];
  const out = [await deliver({ kind: "rfq-confirmation", to: r.email, subject: `We received your request ${r.reference}`, text: lines.join("\n\n"), html: wrap("We received your request", lines) }, r.isTest)];
  const team = process.env.PARTNERS_TEAM_EMAIL?.trim();
  if (team) {
    const t = [`New RFQ ${r.reference} from ${r.company}: ${r.isGeneral ? "general enquiry" : `${r.lineCount} line(s)`}.`, `Open the queue: ${siteUrl("/admin/partners")}`];
    out.push(await deliver({ kind: "rfq-team", to: team, subject: `RFQ ${r.reference}`, text: t.join("\n\n"), html: wrap("New request for quote", t) }, r.isTest));
  }
  return out;
}

/*
 * Explicit admin notification intents: an invitation or status link emailed to the person it was made for. The link
 * IS the message body, so it can only go to that recipient: it is never logged (the log line carries kind + masked
 * address only), never written to the audit trail, and the caller records just the outcome. Same gate as above:
 * dry-run unless PARTNERS_NOTIFY_LIVE=1, and demo/test targets never go live.
 */
export async function notifyInvite(i: { to: string; ventureName: string; path: string; isTest: boolean }): Promise<NotifyOutcome> {
  const url = `${partnersOrigin()}${i.path}`;
  const lines = [`You have been invited to the Hittica Partners portal for ${i.ventureName}.`, `Create your portal account with this one-time link (valid for 7 days, for this email address only): ${url}`, "If you were not expecting this, ignore this email; nothing happens until the link is used."];
  return deliver({ kind: "portal-invite", to: i.to, subject: "Your Hittica Partners portal invitation", text: lines.join("\n\n"), html: wrap("Your portal invitation", lines.slice(0, 1).concat(lines.slice(1).map((l) => l))) .replace(esc(url), `<a href="${esc(url)}" style="color:#9A5B25">${esc(url)}</a>`) }, i.isTest);
}

export async function notifyStatusLink(i: { to: string; reference: string; path: string; isTest: boolean }): Promise<NotifyOutcome> {
  const url = `${partnersOrigin()}${i.path}`;
  const lines = [`Here is the status page for your Hittica application ${i.reference}: ${url}`, "It shows the current stage only and expires in 30 days. Anyone with the link can see that stage, so please do not forward it."];
  return deliver({ kind: "status-link", to: i.to, subject: `Your application status ${i.reference}`, text: lines.join("\n\n"), html: wrap("Your application status", lines).replace(esc(url), `<a href="${esc(url)}" style="color:#9A5B25">${esc(url)}</a>`) }, i.isTest);
}
