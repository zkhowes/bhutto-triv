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
