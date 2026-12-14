-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Invoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OTHER',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "lines" JSONB NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "paidCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "issuedAt" DATETIME,
    "dueAt" DATETIME,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Invoice_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Invoice" ("createdAt", "createdById", "currency", "dueAt", "id", "isDemo", "issuedAt", "lines", "number", "paidCents", "status", "totalCents", "updatedAt", "ventureId") SELECT "createdAt", "createdById", "currency", "dueAt", "id", "isDemo", "issuedAt", "lines", "number", "paidCents", "status", "totalCents", "updatedAt", "ventureId" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");
CREATE INDEX "Invoice_ventureId_status_idx" ON "Invoice"("ventureId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- The earlier index referenced a column that did not exist yet; recreate it properly.
DROP INDEX IF EXISTS "Invoice_onboarding_once";
CREATE UNIQUE INDEX "Invoice_onboarding_once" ON "Invoice"("ventureId") WHERE "kind" = 'ONBOARDING' AND "status" <> 'VOID';
