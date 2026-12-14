-- Checkout attempt claims (stable idempotent payload) + retryable webhook events. Additive.
ALTER TABLE "InvoiceCheckout" ADD COLUMN "attempt" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "InvoiceCheckout" ADD COLUMN "expiresAt" DATETIME;
-- Rows created before this migration all have attempt 0; keep them distinct per invoice.
UPDATE "InvoiceCheckout" SET "attempt" = (SELECT COUNT(*) FROM "InvoiceCheckout" b WHERE b."invoiceId" = "InvoiceCheckout"."invoiceId" AND b."createdAt" < "InvoiceCheckout"."createdAt") + 1;
CREATE UNIQUE INDEX "InvoiceCheckout_invoiceId_attempt_key" ON "InvoiceCheckout"("invoiceId", "attempt");
