import "server-only";
import nodemailer from "nodemailer";

/*
 * Brevo transactional email.
 *
 * Transports, in order:
 *   1. REST API v3  — BREVO_API_KEY (a v3 key, starts with "xkeysib-")
 *   2. SMTP relay   — BREVO_SMTP_USER + BREVO_SMTP_PASS (an SMTP key, starts with "xsmtpsib-"),
 *                     host/port from BREVO_SMTP_HOST / BREVO_SMTP_PORT (default smtp-relay.brevo.com:587)
 * Sender: BREVO_SENDER_EMAIL (must be a verified sender in Brevo) + BREVO_SENDER_NAME.
 *
 * Nothing configured (local dev) → the email is printed to the server console.
 * In development, if every configured transport fails, the email is also printed
 * so codes stay usable; in production the caller gets { ok: false }.
 */

const API_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export interface EmailAttachment {
  /** File name shown to the recipient, e.g. "Hittica-Invoice-HT-123456.pdf" */
  name: string;
  /** Base64-encoded file content */
  content: string;
}

export interface EmailMessage {
  to: { email: string; name?: string | null };
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
  /** Optional Brevo tags for filtering in the dashboard */
  tags?: string[];
}

export type SendResult =
  | { ok: true; id: string | null; mode: "brevo-api" | "brevo-smtp" | "console" }
  | { ok: false; error: string };

const env = () => ({
  apiKey: process.env.BREVO_API_KEY?.trim() || "",
  smtpUser: process.env.BREVO_SMTP_USER?.trim() || "",
  smtpPass: process.env.BREVO_SMTP_PASS?.trim() || "",
  smtpHost: process.env.BREVO_SMTP_HOST?.trim() || "smtp-relay.brevo.com",
  smtpPort: Number(process.env.BREVO_SMTP_PORT) || 587,
  senderEmail: process.env.BREVO_SENDER_EMAIL?.trim() || "",
  senderName: process.env.BREVO_SENDER_NAME?.trim() || "Hittica",
});

/** Never log subjects or bodies in errors: OTP subjects contain the code. */
const describe = (msg: EmailMessage) => `${msg.tags?.join(",") || "email"} → ${msg.to.email}`;

function logToConsole(msg: EmailMessage, reason: string) {
  const files = msg.attachments?.map((a) => `${a.name} (${Math.round((a.content.length * 3) / 4 / 1024)} KB)`).join(", ");
  console.info(
    [
      "",
      `──── ✉  Email (${reason}) ────────────────────────────`,
      `To:      ${msg.to.name ? `${msg.to.name} <${msg.to.email}>` : msg.to.email}`,
      `Subject: ${msg.subject}`,
      files ? `Attach:  ${files}` : null,
      "",
      msg.text,
      "────────────────────────────────────────────────────",
      "",
    ]
      .filter((l) => l !== null)
      .join("\n"),
  );
}

/** Plain-English cause + fix for common Brevo failures. */
function hintFor(status: number | string, message: string): string {
  const m = message.toLowerCase();
  if (m.includes("unauthorized ip") || m.includes("unrecognised ip") || m.includes("unrecognized ip"))
    return "This server's IP isn't authorised in Brevo. Add it under Brevo → Security → Authorised IPs (or turn IP blocking off).";
  if (status === 401 || m.includes("key not found"))
    return 'BREVO_API_KEY is not a valid v3 API key. Create one in Brevo → SMTP & API → API Keys; it starts with "xkeysib-".';
  if (m.includes("sender") && (m.includes("not") || m.includes("invalid") || m.includes("valid")))
    return "BREVO_SENDER_EMAIL is not a verified sender. Verify it in Brevo → Senders, Domains & Dedicated IPs.";
  if (status === 402 || m.includes("credit")) return "The Brevo account is out of email credits.";
  if (m.includes("not activated") || m.includes("suspended")) return "The Brevo account's transactional email isn't activated yet.";
  if (status === "EAUTH" || status === 535) return "SMTP login/password rejected. BREVO_SMTP_PASS must be an SMTP key (starts with \"xsmtpsib-\").";
  return "";
}

let warned = false;
function warnOnce() {
  if (warned) return;
  warned = true;
  const c = env();
  if (c.apiKey && !c.apiKey.startsWith("xkeysib-"))
    console.warn(`[email] BREVO_API_KEY doesn't look like a Brevo v3 API key (expected "xkeysib-…", got ${c.apiKey.length} chars). Sends will likely fail with 401.`);
  if ((c.apiKey || c.smtpUser) && !c.senderEmail) console.warn("[email] BREVO_SENDER_EMAIL is not set.");
}

async function viaApi(msg: EmailMessage, c: ReturnType<typeof env>): Promise<SendResult> {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "api-key": c.apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: c.senderEmail, name: c.senderName },
        to: [{ email: msg.to.email, ...(msg.to.name ? { name: msg.to.name } : {}) }],
        subject: msg.subject,
        htmlContent: msg.html,
        textContent: msg.text,
        ...(msg.attachments?.length ? { attachment: msg.attachments } : {}),
        ...(msg.tags?.length ? { tags: msg.tags } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const raw = await res.text();
    let data: { messageId?: string; message?: string; code?: string } = {};
    try {
      data = JSON.parse(raw);
    } catch {
      /* non-JSON error body */
    }
    if (!res.ok) {
      const message = data.message ?? (raw.slice(0, 200) || res.statusText);
      const hint = hintFor(res.status, message);
      console.error(`[email] Brevo API ${res.status} ${data.code ?? ""} — "${message}" (${describe(msg)})${hint ? `\n        ↳ ${hint}` : ""}`);
      return { ok: false, error: `Brevo API ${res.status}: ${message}` };
    }
    console.info(`[email] sent via Brevo API — ${describe(msg)} (messageId ${data.messageId ?? "?"})`);
    return { ok: true, id: data.messageId ?? null, mode: "brevo-api" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "network error";
    console.error(`[email] Brevo API request failed — ${message} (${describe(msg)})`);
    return { ok: false, error: message };
  }
}

async function viaSmtp(msg: EmailMessage, c: ReturnType<typeof env>): Promise<SendResult> {
  try {
    const transport = nodemailer.createTransport({
      host: c.smtpHost,
      port: c.smtpPort,
      secure: c.smtpPort === 465,
      auth: { user: c.smtpUser, pass: c.smtpPass },
      connectionTimeout: 15_000,
    });
    const info = await transport.sendMail({
      from: { name: c.senderName, address: c.senderEmail },
      to: msg.to.name ? { name: msg.to.name, address: msg.to.email } : msg.to.email,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      attachments: msg.attachments?.map((a) => ({ filename: a.name, content: a.content, encoding: "base64" })),
      headers: msg.tags?.length ? { "X-Mailin-Tag": msg.tags.join(",") } : undefined,
    });
    console.info(`[email] sent via Brevo SMTP — ${describe(msg)} (${info.messageId})`);
    return { ok: true, id: info.messageId ?? null, mode: "brevo-smtp" };
  } catch (err) {
    const e = err as { code?: string; responseCode?: number; response?: string; message?: string };
    const message = (e.response || e.message || "SMTP error").slice(0, 200);
    const hint = hintFor(e.responseCode ?? e.code ?? "", message);
    console.error(`[email] Brevo SMTP ${e.responseCode ?? e.code ?? ""} — "${message}" (${describe(msg)})${hint ? `\n        ↳ ${hint}` : ""}`);
    return { ok: false, error: `Brevo SMTP: ${message}` };
  }
}

export function emailConfigured() {
  const c = env();
  return !!c.senderEmail && (!!c.apiKey || (!!c.smtpUser && !!c.smtpPass));
}

/** Send one transactional email. Never throws. */
export async function sendEmail(msg: EmailMessage): Promise<SendResult> {
  warnOnce();
  const c = env();
  const hasApi = !!c.apiKey;
  const hasSmtp = !!c.smtpUser && !!c.smtpPass;

  if ((!hasApi && !hasSmtp) || !c.senderEmail) {
    logToConsole(msg, !c.senderEmail && (hasApi || hasSmtp) ? "BREVO_SENDER_EMAIL not set — console fallback" : "Brevo not configured — console fallback");
    return { ok: true, id: null, mode: "console" };
  }

  let result: SendResult = { ok: false, error: "no transport" };
  if (hasApi) result = await viaApi(msg, c);
  if (!result.ok && hasSmtp) {
    if (hasApi) console.info(`[email] retrying via Brevo SMTP — ${describe(msg)}`);
    result = await viaSmtp(msg, c);
  }

  if (!result.ok && process.env.NODE_ENV !== "production") {
    logToConsole(msg, "Brevo send failed — dev fallback, see error above");
  }
  return result;
}

/** Absolute site URL for links in emails. */
export function siteUrl(path = "") {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
