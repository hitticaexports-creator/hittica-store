-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredOn" DATETIME NOT NULL,
    "period" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "customerOrderId" TEXT,
    "reference" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "confirmedAt" DATETIME,
    "confirmedById" TEXT,
    "settlementId" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "enteredById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LedgerEntry_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Settlement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "grossCents" INTEGER NOT NULL,
    "refundsCents" INTEGER NOT NULL,
    "costs" JSONB NOT NULL,
    "costsCents" INTEGER NOT NULL,
    "reserveBps" INTEGER NOT NULL,
    "reserveCents" INTEGER NOT NULL,
    "distributableCents" INTEGER NOT NULL,
    "hitticaCents" INTEGER NOT NULL,
    "founderCents" INTEGER NOT NULL,
    "roundingNote" TEXT,
    "lossBroughtForwardCents" INTEGER NOT NULL DEFAULT 0,
    "lossCarriedForwardCents" INTEGER NOT NULL DEFAULT 0,
    "entryCount" INTEGER NOT NULL DEFAULT 0,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "preparedById" TEXT,
    "signedOffById" TEXT,
    "signedOffAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Settlement_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Settlement" ("costs", "costsCents", "createdAt", "currency", "distributableCents", "founderCents", "grossCents", "hitticaCents", "id", "isDemo", "period", "preparedById", "refundsCents", "reserveBps", "reserveCents", "roundingNote", "signedOffAt", "signedOffById", "status", "updatedAt", "ventureId") SELECT "costs", "costsCents", "createdAt", "currency", "distributableCents", "founderCents", "grossCents", "hitticaCents", "id", "isDemo", "period", "preparedById", "refundsCents", "reserveBps", "reserveCents", "roundingNote", "signedOffAt", "signedOffById", "status", "updatedAt", "ventureId" FROM "Settlement";
DROP TABLE "Settlement";
ALTER TABLE "new_Settlement" RENAME TO "Settlement";
CREATE UNIQUE INDEX "Settlement_ventureId_period_key" ON "Settlement"("ventureId", "period");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "LedgerEntry_ventureId_period_idx" ON "LedgerEntry"("ventureId", "period");

-- One live onboarding invoice per venture (no duplicate $999 charge).
CREATE UNIQUE INDEX "Invoice_onboarding_once" ON "Invoice"("ventureId") WHERE "kind" = 'ONBOARDING' AND "status" <> 'VOID';

-- Ledger: unconfirmed entries may be deleted; confirmed ones are permanent; entries in a signed-off settlement are frozen.
CREATE TRIGGER "LedgerEntry_no_delete_confirmed" BEFORE DELETE ON "LedgerEntry" WHEN OLD."confirmedAt" IS NOT NULL BEGIN SELECT RAISE(ABORT, 'Confirmed ledger entries are permanent'); END;
CREATE TRIGGER "LedgerEntry_frozen" BEFORE UPDATE ON "LedgerEntry" WHEN OLD."settlementId" IS NOT NULL BEGIN SELECT RAISE(ABORT, 'Ledger entry belongs to a signed-off settlement'); END;
CREATE TRIGGER "LedgerEntry_core_immutable" BEFORE UPDATE ON "LedgerEntry" WHEN OLD."kind" <> NEW."kind" OR OLD."amountCents" <> NEW."amountCents" OR OLD."taxCents" <> NEW."taxCents" OR OLD."occurredOn" <> NEW."occurredOn" OR OLD."period" <> NEW."period" OR OLD."ventureId" <> NEW."ventureId" BEGIN SELECT RAISE(ABORT, 'Ledger amounts cannot be edited; add an adjusting entry'); END;
