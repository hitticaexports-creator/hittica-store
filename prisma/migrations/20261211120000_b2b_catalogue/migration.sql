-- CreateTable
CREATE TABLE "B2BProduct" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "importId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "highlights" JSONB NOT NULL DEFAULT [],
    "customization" JSONB NOT NULL DEFAULT [],
    "specifications" JSONB NOT NULL DEFAULT [],
    "image" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "B2BEnquiry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "productId" TEXT,
    "productTitle" TEXT,
    "productReference" TEXT,
    "company" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "requirements" TEXT NOT NULL,
    "phone" TEXT,
    "specs" TEXT,
    "branding" TEXT,
    "packaging" TEXT,
    "sampleRequired" BOOLEAN NOT NULL DEFAULT false,
    "targetDate" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "internalNote" TEXT,
    "ipHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "B2BEnquiry_productId_fkey" FOREIGN KEY ("productId") REFERENCES "B2BProduct" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "B2BProduct_importId_key" ON "B2BProduct"("importId");

-- CreateIndex
CREATE UNIQUE INDEX "B2BProduct_reference_key" ON "B2BProduct"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "B2BProduct_slug_key" ON "B2BProduct"("slug");

-- CreateIndex
CREATE INDEX "B2BProduct_status_category_idx" ON "B2BProduct"("status", "category");

-- CreateIndex
CREATE UNIQUE INDEX "B2BEnquiry_reference_key" ON "B2BEnquiry"("reference");

-- CreateIndex
CREATE INDEX "B2BEnquiry_status_createdAt_idx" ON "B2BEnquiry"("status", "createdAt");

-- CreateIndex
CREATE INDEX "B2BEnquiry_email_createdAt_idx" ON "B2BEnquiry"("email", "createdAt");

-- CreateIndex
CREATE INDEX "B2BEnquiry_ipHash_createdAt_idx" ON "B2BEnquiry"("ipHash", "createdAt");
