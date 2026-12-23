-- Additive only: one nullable column and one category. Safe to run again.
-- Applied with 'prisma db execute', never 'prisma db push' (see 2026-12-23-audit.sql).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "preferences" JSONB;
INSERT INTO "Category" ("id", "name", "type", "icon", "color", "sortOrder", "isDefault")
SELECT 'cat_income_full_time_job', 'Full-time Job', 'income', 'Briefcase', 'chart-2', 8, c."isDefault"
FROM "Category" c
WHERE c."name" = 'Part-time Job' AND c."type" = 'income'
  AND NOT EXISTS (SELECT 1 FROM "Category" x WHERE x."name" = 'Full-time Job' AND x."type" = 'income')
LIMIT 1;
