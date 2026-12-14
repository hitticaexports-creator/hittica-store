-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Venture" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "applicationId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accessState" TEXT NOT NULL DEFAULT 'ONBOARDING',
    "activatedAt" DATETIME,
    "activationVia" TEXT,
    "activatedById" TEXT,
    "waiverReason" TEXT,
    "settlementReserveBps" INTEGER,
    "termsConfirmedAt" DATETIME,
    "termsConfirmedById" TEXT,
    "termsNote" TEXT
);
INSERT INTO "new_Venture" ("applicationId", "createdAt", "currency", "id", "isDemo", "name") SELECT "applicationId", "createdAt", "currency", "id", "isDemo", "name" FROM "Venture";
DROP TABLE "Venture";
ALTER TABLE "new_Venture" RENAME TO "Venture";
CREATE UNIQUE INDEX "Venture_applicationId_key" ON "Venture"("applicationId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
