-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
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

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "receivedAt" DATETIME NOT NULL,
    "recordedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Settlement" (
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
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "preparedById" TEXT,
    "signedOffById" TEXT,
    "signedOffAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Settlement_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "scheduledFor" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "comment" TEXT,
    "decidedAt" DATETIME,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SocialPost_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fileName" TEXT,
    "rowCount" INTEGER NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImportBatch_ventureId_fkey" FOREIGN KEY ("ventureId") REFERENCES "Venture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MetricPoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ventureId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "channel" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    CONSTRAINT "MetricPoint_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE INDEX "Invoice_ventureId_status_idx" ON "Invoice"("ventureId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");

-- CreateIndex
CREATE INDEX "Payment_ventureId_idx" ON "Payment"("ventureId");

-- CreateIndex
CREATE UNIQUE INDEX "Settlement_ventureId_period_key" ON "Settlement"("ventureId", "period");

-- CreateIndex
CREATE INDEX "SocialPost_ventureId_scheduledFor_idx" ON "SocialPost"("ventureId", "scheduledFor");

-- CreateIndex
CREATE INDEX "ImportBatch_ventureId_kind_idx" ON "ImportBatch"("ventureId", "kind");

-- CreateIndex
CREATE INDEX "MetricPoint_ventureId_kind_date_idx" ON "MetricPoint"("ventureId", "kind", "date");

-- Payments are an append-only ledger; signed-off settlements are frozen.
CREATE TRIGGER "Payment_no_update" BEFORE UPDATE ON "Payment" BEGIN SELECT RAISE(ABORT, 'Payment is append-only'); END;
CREATE TRIGGER "Payment_no_delete" BEFORE DELETE ON "Payment" BEGIN SELECT RAISE(ABORT, 'Payment is append-only'); END;
CREATE TRIGGER "Settlement_frozen_update" BEFORE UPDATE ON "Settlement" WHEN OLD."status" = 'SIGNED_OFF' BEGIN SELECT RAISE(ABORT, 'Signed-off settlement is immutable'); END;
CREATE TRIGGER "Settlement_frozen_delete" BEFORE DELETE ON "Settlement" WHEN OLD."status" = 'SIGNED_OFF' BEGIN SELECT RAISE(ABORT, 'Signed-off settlement is immutable'); END;
