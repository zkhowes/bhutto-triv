import { test, expect, seedLeague, playerPage, prisma, playGame } from "./support";

test("resolved flags count even after cancellation and test games stay off the mountain", async ({ browser }) => {
  const s = await seedLeague(3);
  await playGame(s);
  const player = s.others[0];
  const page = await playerPage(browser, player);
  const read = async () => (await page.request.get("/api/users/monkdom")).json();
  const initial = await read();
  const flag = await prisma.flagReview.create({ data: {
    gameId: s.gameId, roundId: s.roundId, flaggedById: player.leaguePlayerId, objection: "Ambiguous prompt",
  } });
  expect(await read()).toEqual(initial);
  await prisma.flagReview.update({ where: { id: flag.id }, data: { status: "disagreed", resolvedAt: new Date() } });
  expect(await read()).toMatchObject({ score: initial.score - 3, last: { quests: { "Flag decisions": -3 } } });
  await prisma.round.update({ where: { id: s.roundId }, data: { isCancelled: true, status: "cancelled" } });
  await prisma.flagReview.update({ where: { id: flag.id }, data: { status: "agreed" } });
  // The correct guess from round one is now void, the successful flag is still worth three.
  expect(await read()).toMatchObject({ score: initial.score + 2, last: { quests: { "Flag decisions": 3 } } });
  await prisma.league.update({ where: { id: s.leagueId }, data: { type: "test" } });
  expect(await read()).toMatchObject({ score: 0 });
});

test("only a missed required turn costs steps when a round closes", async ({ browser }) => {
  const { authorOf, authorSubmits, playRound } = await import("./support");
  const { closeRound } = await import("../src/lib/game-engine");
  const s = await seedLeague(3);
  await playRound(s, 1);
  await playRound(s, 2);
  const author = await authorOf(s, 3);
  const [optional, required] = [s.author, ...s.others].filter(p => p.leaguePlayerId !== author.leaguePlayerId);
  const round = await prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, number: 3 } });
  await authorSubmits({ ...s, author, roundId: round.id });
  await prisma.gamePlayerState.update({
    where: { gameId_leaguePlayerId: { gameId: s.gameId, leaguePlayerId: optional.leaguePlayerId } },
    data: { points: 0, isEliminated: true },
  });
  await closeRound(round.id);
  for (const player of [optional, required]) {
    const absence = await prisma.roundAnswer.findFirstOrThrow({
      where: { roundId: round.id, leaguePlayerId: player.leaguePlayerId, isAbsent: true },
    });
    expect(absence.pointsWon < 0).toBe(player === required);
    const page = await playerPage(browser, player);
    const result = await page.request.get("/api/users/monkdom");
    expect(await result.json()).toMatchObject({ last: { quests: { "Missed turns": player === required ? -2 : 0 } } });
  }
});
