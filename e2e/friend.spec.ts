import { test, expect, seedLeague, authorSubmits, playerPage, betAndAnswer, prisma, authorOf } from "./support";

test("back a friend privately, miss my own answer and see the net @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  // Pick a backer who gets to wager again immediately.
  const next = await authorOf(s, 2);
  const me = s.others.find(p => p.leaguePlayerId !== next.leaguePlayerId)!;
  const friend = s.others.find(p => p !== me)!;
  const page = await playerPage(browser, me);
  await page.goto(`/games/${s.gameId}`);
  for (const invalid of [{ betAmount: 20 }, { betAmount: 1, isBlindBet: true }]) {
    const result = await page.request.post(`/api/rounds/${s.roundId}/bet`, { data: {
      leaguePlayerId: me.leaguePlayerId, backedPlayerId: friend.leaguePlayerId, friendStake: 1, ...invalid,
    } });
    expect(result.status()).toBe(400);
  }
  const back = page.getByRole("button", { name: /back a friend/i });
  await expect(back).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal category" }).click();
  await page.getByRole("group", { name: "Quick wagers" }).getByRole("button", { name: "Half" }).click();
  await back.click();
  await page.getByRole("button", { name: new RegExp(friend.nickname) }).click();
  await page.getByRole("button", { name: "Back for 3 points" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-friend.png`, fullPage: true });
  await page.getByRole("button", { name: /^Wager/ }).click();
  await page.getByRole("radio", { name: /Nepal/ }).click();
  await page.getByRole("button", { name: "Rate 4 of 5 stars" }).click();
  await page.getByRole("button", { name: "Lock in answer" }).click();
  await expect(page.getByText("Locked in")).toBeVisible();

  const receipt = page.getByText(`You backed ${friend.nickname} for 3.`);
  await expect(receipt).toBeVisible();
  await page.reload();
  await expect(receipt).toBeVisible();

  const other = await playerPage(browser, friend);
  const read = async () => {
    const response = await other.request.get(`/api/rounds/${s.roundId}`);
    expect(response.ok()).toBe(true);
    const round = await response.json();
    return round.answers.find((a: { leaguePlayerId: string }) => a.leaguePlayerId === me.leaguePlayerId);
  };
  expect((await read()).backedPlayerId).toBeFalsy();
  expect((await read()).friendStake).toBeFalsy();
  await betAndAnswer(s, friend, 3, "B");
  expect(await read()).toMatchObject({ backedPlayerId: friend.leaguePlayerId, friendStake: 3, friendPoints: 3, pointsWon: -7 });
  const state = await prisma.gamePlayerState.findFirstOrThrow({ where: { gameId: s.gameId, leaguePlayerId: me.leaguePlayerId } });
  expect(state.points).toBe(13);
  const round = await prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, number: 2 } });
  await authorSubmits({ ...s, roundId: round.id, author: next }, {
    category: "Music", questionText: "Which of these instruments has keys?",
    answerFormat: "multiple_choice", optionA: "Piano", optionB: "Violin", optionC: "Drum", optionD: "Harp", correctOption: "A",
  });
  await page.reload();
  await page.getByRole("button", { name: "Reveal category" }).click();
  await expect(page.getByRole("slider", { name: "Wager" })).toBeVisible();
  await expect(back).toHaveCount(0);
  const retry = await page.request.post(`/api/rounds/${round.id}/bet`, { data: {
    leaguePlayerId: me.leaguePlayerId, betAmount: 2, backedPlayerId: s.author.leaguePlayerId, friendStake: 1,
  } });
  expect(retry.status()).toBe(400);
});

test("no friend wager in a two-person game, even by direct request", async ({ browser }) => {
  const s = await seedLeague(2);
  await authorSubmits(s);
  const me = s.others[0];
  const page = await playerPage(browser, me);
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: "Reveal category" }).click();
  await expect(page.getByRole("slider", { name: "Wager" })).toBeVisible();
  await expect(page.getByRole("button", { name: /back a friend/i })).toHaveCount(0);
  for (const target of [me, s.author]) {
    const result = await page.request.post(`/api/rounds/${s.roundId}/bet`, { data: {
      leaguePlayerId: me.leaguePlayerId, betAmount: 2, backedPlayerId: target.leaguePlayerId, friendStake: 1,
    } });
    expect(result.status()).toBe(400);
  }
});

test("a commissioner correction settles both sides again", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  const [me, friend] = s.others;
  const { placeBet, submitAnswer } = await import("../src/lib/game-engine");
  await placeBet(s.roundId, me.leaguePlayerId, me.userId, 6, false, friend.leaguePlayerId, 2);
  await submitAnswer(s.roundId, me.leaguePlayerId, { selectedOption: "A", questionRating: 4 });
  await betAndAnswer(s, friend, 2, "B");
  const read = () => prisma.roundAnswer.findFirstOrThrow({ where: { roundId: s.roundId, leaguePlayerId: me.leaguePlayerId } });
  expect(await read()).toMatchObject({ pointsWon: -4, friendPoints: 2 });
  const admin = await playerPage(browser, s.commissioner);
  for (const preview of [true, false]) {
    const response = await admin.request.post(`/api/rounds/${s.roundId}/regrade`, { data: {
      question: { correctOption: "A" }, reason: "Testing a corrected key", preview, notify: false,
    } });
    expect(response.ok()).toBe(true);
    if (preview) {
      expect((await response.json()).projection.answers).toContainEqual(expect.objectContaining({
        leaguePlayerId: me.leaguePlayerId, after: expect.objectContaining({ pointsWon: 4 }),
      }));
      expect(await read()).toMatchObject({ pointsWon: -4, friendPoints: 2 });
    }
  }
  expect(await read()).toMatchObject({ pointsWon: 4, friendPoints: -2 });
  expect((await prisma.gamePlayerState.findFirstOrThrow({ where: { gameId: s.gameId, leaguePlayerId: me.leaguePlayerId } })).points).toBe(24);
});
