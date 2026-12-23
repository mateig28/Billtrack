-- Additive only: one nullable column and indexes. Safe to run again.
-- Applied with 'prisma db execute', never 'prisma db push': that would also drop older columns some databases still have.
ALTER TABLE "RecurringRule" ADD COLUMN IF NOT EXISTS "anchorDay" INTEGER;
CREATE INDEX IF NOT EXISTS "AiCache_expiresAt_idx" ON "AiCache"("expiresAt");
CREATE INDEX IF NOT EXISTS "ImportBatch_userId_createdAt_idx" ON "ImportBatch"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "RecurringRule_active_nextDate_idx" ON "RecurringRule"("active", "nextDate");
CREATE INDEX IF NOT EXISTS "SavingGoal_userId_idx" ON "SavingGoal"("userId");
CREATE INDEX IF NOT EXISTS "SavingsDeposit_userId_date_idx" ON "SavingsDeposit"("userId", "date");
CREATE INDEX IF NOT EXISTS "Subcategory_userId_idx" ON "Subcategory"("userId");
CREATE INDEX IF NOT EXISTS "Transaction_importBatchId_idx" ON "Transaction"("importBatchId");
CREATE INDEX IF NOT EXISTS "Transaction_subcategoryId_idx" ON "Transaction"("subcategoryId");
CREATE INDEX IF NOT EXISTS "WishlistItem_userId_idx" ON "WishlistItem"("userId");
