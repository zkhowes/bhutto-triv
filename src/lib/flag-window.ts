import type { Prisma } from "@prisma/client";

/**
 * Rounds whose existence closes the flag window on `round`: a later graded
 * round in the same game, or any round of a game started after this one (the
 * next game, or the next season's first game). Once play has moved on, a flag
 * can no longer reopen a finished game underneath it.
 */
export function flagWindowClosers(
  round: { gameId: string; number: number; game: { createdAt: Date } },
  leagueId: string,
): Prisma.RoundWhereInput {
  return {
    OR: [
      { gameId: round.gameId, number: { gt: round.number }, isCancelled: false, status: "graded" },
      { game: { season: { leagueId }, createdAt: { gt: round.game.createdAt } } },
    ],
  };
}
