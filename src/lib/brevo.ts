import "server-only";

/*
 * Brevo transactional email (REST API v3, no SDK).
 * Env: BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME.
 * Without an API key (local dev) — or if Brevo rejects the request outside
 * production — the email is logged to the server console instead.
 */

const ENDPOINT = "https://api.brevo.com/v3/smtp/email";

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

export type SendResult = { ok: true; id: string | null; mode: "brevo" | "console" } | { ok: false; error: string };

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

export function emailConfigured() {
  return !!process.env.BREVO_API_KEY;
}

/** Send one transactional email. Never throws. */
export async function sendEmail(msg: EmailMessage): Promise<SendResult> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || "Hittica";

  if (!apiKey || !senderEmail) {
    logToConsole(msg, "BREVO_API_KEY not set — console fallback");
    return { ok: true, id: null, mode: "console" };
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: msg.to.email, ...(msg.to.name ? { name: msg.to.name } : {}) }],
        subject: msg.subject,
        htmlContent: msg.html,
        textContent: msg.text,
        ...(msg.attachments?.length ? { attachment: msg.attachments } : {}),
        ...(msg.tags?.length ? { tags: msg.tags } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string; code?: string };
    if (!res.ok) {
      const error = `Brevo ${res.status}: ${data.message ?? data.code ?? "request failed"}`;
      // Never log the subject/body here: OTP subjects contain the code.
      console.error(`[email] ${error} — ${msg.tags?.join(",") || "email"} to ${msg.to.email}`);
      if (process.env.NODE_ENV !== "production") logToConsole(msg, "Brevo rejected the request — dev fallback");
      return { ok: false, error };
    }
    return { ok: true, id: data.messageId ?? null, mode: "brevo" };
  } catch (err) {
    const error = err instanceof Error ? err.message : "network error";
    console.error(`[email] send failed — ${error}`);
    if (process.env.NODE_ENV !== "production") logToConsole(msg, "network error — dev fallback");
    return { ok: false, error };
  }
}

/** Absolute site URL for links in emails. */
export function siteUrl(path = "") {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
