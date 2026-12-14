-- CreateTable
CREATE TABLE "FounderApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "phone" TEXT,
    "brandName" TEXT,
    "track" TEXT NOT NULL,
    "categories" JSONB NOT NULL DEFAULT [],
    "stage" TEXT NOT NULL,
    "audience" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "internalNote" TEXT,
    "history" JSONB NOT NULL DEFAULT [],
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "ipHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PartnerRfq" (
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
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "internalNote" TEXT,
    "history" JSONB NOT NULL DEFAULT [],
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "ipHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PartnerRfqItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rfqId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "PartnerRfqItem_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "PartnerRfq" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "FounderApplication_reference_key" ON "FounderApplication"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "FounderApplication_idempotencyKey_key" ON "FounderApplication"("idempotencyKey");

-- CreateIndex
CREATE INDEX "FounderApplication_status_createdAt_idx" ON "FounderApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FounderApplication_email_createdAt_idx" ON "FounderApplication"("email", "createdAt");

-- CreateIndex
CREATE INDEX "FounderApplication_ipHash_createdAt_idx" ON "FounderApplication"("ipHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerRfq_reference_key" ON "PartnerRfq"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerRfq_idempotencyKey_key" ON "PartnerRfq"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PartnerRfq_status_createdAt_idx" ON "PartnerRfq"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PartnerRfq_email_createdAt_idx" ON "PartnerRfq"("email", "createdAt");

-- CreateIndex
CREATE INDEX "PartnerRfq_ipHash_createdAt_idx" ON "PartnerRfq"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "PartnerRfqItem_rfqId_idx" ON "PartnerRfqItem"("rfqId");
