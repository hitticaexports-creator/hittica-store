"use client";

import { MessageCircle } from "lucide-react";
import { useStoreSettings } from "@/components/shell/SettingsProvider";
import { quoteMessage, whatsappLink, type QuoteMessageInput } from "@/lib/b2b/whatsapp";

/**
 * "WhatsApp" action tied to the configured Hittica Business number. Renders nothing until that
 * number is set in Admin → Settings (or HITTICA_BUSINESS_WHATSAPP), so the web quote form is
 * always the guaranteed route. The buyer reviews and sends the message inside WhatsApp.
 */
export default function WhatsAppButton({
  message,
  className = "",
  label = "WhatsApp",
}: {
  message: QuoteMessageInput;
  className?: string;
  label?: string;
}) {
  const { b2bWhatsapp } = useStoreSettings();
  if (!b2bWhatsapp) return null;
  return (
    <a
      href={whatsappLink(b2bWhatsapp, quoteMessage(message))}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      <MessageCircle className="size-4" strokeWidth={1.25} aria-hidden />
      {label}
      <span className="sr-only"> (opens WhatsApp in a new tab)</span>
    </a>
  );
}
