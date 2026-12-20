BEGIN;
ALTER TABLE "RoundAnswer"
  ADD COLUMN IF NOT EXISTS "backedGameId" TEXT,
  ADD COLUMN IF NOT EXISTS "backedPlayerId" TEXT,
  ADD COLUMN IF NOT EXISTS "friendStake" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "friendPoints" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS "RoundAnswer_backedGameId_leaguePlayerId_key"
  ON "RoundAnswer" ("backedGameId", "leaguePlayerId");
COMMIT;
