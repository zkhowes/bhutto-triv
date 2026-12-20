import { test, expect, seedLeague, playerPage, prisma, playRound } from "./support";

test("make a question between turns, save it, queue it for my next turn @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const me = s.others[0];
  const page = await playerPage(browser, me);
  await page.goto("/questions/workshop");
  await expect(page.getByRole("heading", { name: "Questions" })).toBeVisible();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();

  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByRole("button", { name: "Space" }).click();
  await page.getByRole("list", { name: "Ideas" }).getByRole("button", { name: /How tall/ }).click();
  await expect(page.getByText("Keep this one?")).toBeVisible();
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page.getByText("Saved to your library")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Saved 1" })).toBeVisible();

  await page.getByRole("button", { name: /How tall is the highest peak/ }).click();
  await page.getByRole("button", { name: "Ask on my next turn" }).click();
  await expect(page.getByText("Next turn", { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-library-saved.png`, fullPage: true, animations: "disabled" });
  const draft = await prisma.questionDraft.findFirstOrThrow({ where: { userId: me.userId } });
  expect(draft).toMatchObject({ answerFormat: "price_is_right", correctAnswer: "8849", useOnNextRound: true });
});

test("a played question can be saved to ask again", async ({ browser }) => {
  const s = await seedLeague(3);
  await playRound(s, 1);
  const page = await playerPage(browser, s.author);
  await page.goto("/questions/workshop");
  await page.getByRole("tab", { name: /Played/ }).click();
  await page.getByRole("button", { name: /Jomolhari/ }).click();
  await expect(page.getByRole("list", { name: "How everyone did" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Save to library to ask again" }).click();
  await expect(page.getByRole("tab", { name: "Saved 1" })).toBeVisible();
  const draft = await prisma.questionDraft.findFirstOrThrow({ where: { userId: s.author.userId } });
  expect(draft).toMatchObject({ answerFormat: "multiple_choice", correctOption: "B" });
});

test("a replay is blocked for the original league and playable once elsewhere @desktop", async ({ browser }) => {
  const a = await seedLeague();
  await playRound(a, 1);
  const original = await prisma.question.findUniqueOrThrow({ where: { roundId: a.roundId } });
  const b = await seedLeague();
  await prisma.leaguePlayer.update({ where: { id: b.author.leaguePlayerId }, data: { userId: a.author.userId } });
  const page = await playerPage(browser, a.author);
  await page.goto("/questions/workshop");
  await page.getByRole("tab", { name: /Played/ }).click();
  await page.getByRole("button", { name: /Jomolhari/ }).click();
  await page.getByRole("button", { name: "Save to library to ask again" }).click();
  await page.getByRole("tab", { name: "Saved 1" }).click();
  await page.getByRole("button", { name: /Jomolhari/ }).click();
  await page.getByRole("button", { name: "Ask on my next turn" }).click();
  await expect(page.getByText("Next turn", { exact: true })).toBeVisible();

  // Simulate the next turn in A after the draft was queued.
  const next = await prisma.round.update({ where: { gameId_number: { gameId: a.gameId, number: 2 } },
    data: { atBatPlayerId: a.author.leaguePlayerId } });
  const { tryAutoSubmitFromBank } = await import("../src/lib/game-engine");
  await tryAutoSubmitFromBank(next.id);
  await page.goto(`/games/${a.gameId}`);
  await page.getByRole("button", { name: /Pick from your library/ }).click();
  await expect(page.getByRole("button", { name: /Already played in this league/ })).toBeDisabled();
  await page.goto(`/games/${b.gameId}`);
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect(await prisma.question.findUnique({ where: { roundId: b.roundId } })).toMatchObject({ originalQuestionId: original.id, isReplay: true });
});

test("two authors racing to ask the same prompt reserve it once, including across seasons", async () => {
  const { submitQuestion } = await import("../src/lib/game-engine");
  const { MC_QUESTION } = await import("./support");
  const a = await seedLeague();
  const later = await prisma.season.create({ data: { leagueId: a.leagueId, number: 2 } });
  const game = await prisma.game.create({ data: { seasonId: later.id, number: 1, status: "active" } });
  const second = await prisma.round.create({ data: { gameId: game.id, number: 1, atBatPlayerId: a.others[0].leaguePlayerId, status: "awaiting_question" } });
  const ask = (i: number) => {
    const player = i ? a.others[0] : a.author;
    return submitQuestion(i ? second.id : a.roundId, { ...MC_QUESTION,
      questionText: i ? MC_QUESTION.questionText.toUpperCase().replace(" ", "    ") : MC_QUESTION.questionText,
      creatorUserId: player.userId, leaguePlayerId: player.leaguePlayerId });
  };
  const results = await Promise.allSettled([ask(0), ask(1)]);
  const winner = results.findIndex(r => r.status === "fulfilled");
  expect(winner).toBeGreaterThanOrEqual(0);
  expect(results[1-winner]).toMatchObject({ status: "rejected", reason: { message: "This question was already played in this league." } });
  expect(results[winner]).toMatchObject({ value: await ask(winner) });
  expect(await prisma.question.count({ where: { roundId: { in: [a.roundId, second.id] } } })).toBe(1);
});
