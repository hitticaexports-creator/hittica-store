-- AlterTable
ALTER TABLE "FounderApplication" ADD COLUMN "consentAt" DATETIME;
ALTER TABLE "FounderApplication" ADD COLUMN "consentVersion" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PartnerRfq" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "country" TEXT NOT NULL,
    "businessType" TEXT,
    "timing" TEXT NOT NULL,
    "customisation" TEXT,
    "notes" TEXT,
    "isGeneral" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "internalNote" TEXT,
    "history" JSONB NOT NULL DEFAULT [],
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "ipHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_PartnerRfq" ("businessType", "company", "contactName", "country", "createdAt", "customisation", "email", "history", "id", "idempotencyKey", "internalNote", "ipHash", "isTest", "notes", "phone", "reference", "status", "timing", "updatedAt") SELECT "businessType", "company", "contactName", "country", "createdAt", "customisation", "email", "history", "id", "idempotencyKey", "internalNote", "ipHash", "isTest", "notes", "phone", "reference", "status", "timing", "updatedAt" FROM "PartnerRfq";
DROP TABLE "PartnerRfq";
ALTER TABLE "new_PartnerRfq" RENAME TO "PartnerRfq";
CREATE UNIQUE INDEX "PartnerRfq_reference_key" ON "PartnerRfq"("reference");
CREATE UNIQUE INDEX "PartnerRfq_idempotencyKey_key" ON "PartnerRfq"("idempotencyKey");
CREATE INDEX "PartnerRfq_status_createdAt_idx" ON "PartnerRfq"("status", "createdAt");
CREATE INDEX "PartnerRfq_email_createdAt_idx" ON "PartnerRfq"("email", "createdAt");
CREATE INDEX "PartnerRfq_ipHash_createdAt_idx" ON "PartnerRfq"("ipHash", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
