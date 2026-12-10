ALTER TABLE "Product" ADD COLUMN "colorImages" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Product" ADD COLUMN "groupedImportId" TEXT;
CREATE UNIQUE INDEX "Product_groupedImportId_key" ON "Product"("groupedImportId");
