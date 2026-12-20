-- Add nullable reservation keys before db push. Existing questions keep their
-- historical content and remain subject to the league-wide history check.
BEGIN;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "reservedPrompt" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "reservedRoot" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Question_reservedPrompt_key" ON "Question" ("reservedPrompt");
CREATE UNIQUE INDEX IF NOT EXISTS "Question_reservedRoot_key" ON "Question" ("reservedRoot");
COMMIT;
