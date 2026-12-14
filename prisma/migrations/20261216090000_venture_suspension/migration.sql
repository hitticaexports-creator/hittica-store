-- Admin pause of a venture (founder access gate). Additive; onboarding state and all data are untouched.
ALTER TABLE "Venture" ADD COLUMN "suspendedAt" DATETIME;
ALTER TABLE "Venture" ADD COLUMN "suspendedReason" TEXT;
ALTER TABLE "Venture" ADD COLUMN "suspendedById" TEXT;
