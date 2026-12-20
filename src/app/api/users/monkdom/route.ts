import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { climb, type QuestGame } from "@/lib/monkdom";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // One row per game. Joining only our answer prevents an author's quest
  // being multiplied by the number of friends who rated the question.
  const games = await prisma.$queryRaw<QuestGame[]>`
    WITH rounds AS (
      SELECT g.id, g."completedAt", g.number AS game, s.number AS season, l.name AS league,
        r.status = 'graded' AND NOT r."isCancelled" AS graded,
        a."isCorrect", a."pointsWon", a."isAbsent", a."answeredAt", f.status AS flag,
        r."atBatPlayerId" = p.id AS author,
        CASE WHEN r."atBatPlayerId" = p.id THEN (
          SELECT avg(b."questionRating") FROM "RoundAnswer" b
          WHERE b."roundId" = r.id AND NOT b."isAbsent" AND b."leaguePlayerId" <> p.id
        ) END AS rating
      FROM "LeaguePlayer" p
      JOIN "GamePlayerState" ps ON ps."leaguePlayerId" = p.id
      JOIN "Game" g ON ps."gameId" = g.id
      JOIN "Season" s ON s.id = g."seasonId"
      JOIN "League" l ON l.id = s."leagueId"
      JOIN "Round" r ON r."gameId" = g.id
      LEFT JOIN "RoundAnswer" a ON a."roundId" = r.id AND a."leaguePlayerId" = p.id
      LEFT JOIN "FlagReview" f ON f."roundId" = r.id AND f."flaggedById" = p.id
      WHERE p."userId" = ${session.user.id} AND NOT p."isFake" AND l.type <> 'test'
        AND g.status = 'completed' AND g."completedAt" IS NOT NULL
    )
    SELECT league, game, season,
      count(*) FILTER (WHERE graded AND "isCorrect" AND NOT "isAbsent")::int AS correct,
      count(*) FILTER (WHERE graded AND "isAbsent" AND "pointsWon" < 0)::int AS absent,
      count(*) FILTER (WHERE graded AND rating >= 4)::int AS high,
      count(*) FILTER (WHERE graded AND rating < 2)::int AS low,
      count(*) FILTER (WHERE flag = 'agreed')::int AS upheld,
      count(*) FILTER (WHERE flag = 'disagreed')::int AS denied
    FROM rounds GROUP BY id, "completedAt", league, game, season
    HAVING bool_or((graded AND (author OR ("answeredAt" IS NOT NULL AND NOT "isAbsent")))
      OR flag IN ('agreed', 'disagreed'))
    ORDER BY "completedAt", id`;
  return Response.json(climb(games), { headers: { "Cache-Control": "private, no-store" } });
}
