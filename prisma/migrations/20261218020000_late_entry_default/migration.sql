-- 24 hours of late entry by default. Seasons without a setting get it too.
UPDATE "Season" SET "lateEntryHours" = 24 WHERE "lateEntryHours" IS NULL;
ALTER TABLE "Season" ALTER COLUMN "lateEntryHours" SET DEFAULT 24;
ALTER TABLE "Season" ALTER COLUMN "lateEntryHours" SET NOT NULL;
