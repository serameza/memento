-- Temporary accounts of the public demo (DEMO_MODE), erased after this date.
ALTER TABLE "User" ADD COLUMN "demoExpiresAt" TIMESTAMP(3);

CREATE INDEX "User_demoExpiresAt_idx" ON "User"("demoExpiresAt");
