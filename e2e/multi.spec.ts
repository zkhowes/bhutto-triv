import { test, expect, seedLeague, playerPage, prisma } from "./support";

test("write six options, select a set and win against a partial set @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const author = await playerPage(browser, s.author);
  const url = `/games/${s.gameId}`;
  await author.goto(url);
  await author.getByRole("button", { name: /Write your own/ }).click();
  await author.getByRole("button", { name: /Select all that apply/i }).click();
  await author.getByLabel("Ask it").fill("Which of these numbers are prime?");
  const next = author.getByRole("button", { name: "Next" });
  await next.click();
  const choices = ["Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen"];
  for (const [i, label] of choices.entries()) {
    if (i >= 4) await author.getByRole("button", { name: /Add choice/i }).click();
    await author.getByLabel(`Choice ${i + 1}`, { exact: true }).fill(label);
  }
  const keys = author.getByRole("checkbox");
  await keys.nth(0).check();
  await expect(next).toBeDisabled();
  await keys.nth(2).check();
  await next.click();
  await author.getByRole("radio", { name: "Geography" }).click();
  await author.getByRole("button", { name: "Preview" }).click();
  await author.getByRole("button", { name: "Ask this question" }).click();
  await expect(author.getByText("Your question is live")).toBeVisible();

  for (const [i, player] of s.others.entries()) {
    const page = await playerPage(browser, player);
    await page.goto(url);
    await page.getByRole("button", { name: "Reveal category" }).click();
    await page.getByRole("button", { name: /^Wager/ }).click();
    const lock = page.getByRole("button", { name: "Lock in answer" });
    await page.getByRole("button", { name: "Rate 4 of 5 stars" }).click();
    await expect(lock).toBeDisabled();
    for (const choice of choices) await expect(page.getByRole("checkbox", { name: new RegExp(choice) })).toBeVisible();
    const toggle = (name: string) => page.getByRole("checkbox", { name: new RegExp(name) }).click();
    await toggle("Thirteen");
    await toggle("Twelve");
    await toggle("Twelve");
    if (i === 1) await toggle("Eleven");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/shots/${test.info().project.name}-multi.png`, fullPage: true });
    await lock.click();
    if (i === 0) await expect(page.getByText("Locked in")).toBeVisible();
    else await expect.poll(async () => (await prisma.round.findUniqueOrThrow({ where: { id: s.roundId } })).status).toBe("graded");
  }
  for (const [i, player] of s.others.entries()) {
    const row = await prisma.roundAnswer.findFirstOrThrow({ where: { roundId: s.roundId, leaguePlayerId: player.leaguePlayerId } });
    expect(row.isCorrect).toBe(i === 1);
    expect(row.pointsWon).toBe((i === 1 ? 1 : -1) * row.betAmount!);
  }
});

test("fewest mistakes ties, friend payout and correction use the same key", async ({ browser }) => {
  const { authorSubmits, betAndAnswer } = await import("./support");
  const { placeBet, submitAnswer } = await import("../src/lib/game-engine");
  const s = await seedLeague(4);
  await authorSubmits(s, {
    category: "Geography", questionText: "Which of these countries border Bhutan?",
    answerFormat: "multi_select", orderingItems: ["India", "Nepal", "China", "Japan"], correctOption: "AC",
  });
  const [me, friend, other] = s.others;
  await placeBet(s.roundId, me.leaguePlayerId, me.userId, 3, false, friend.leaguePlayerId, 2);
  const page = await playerPage(browser, me);
  const response = await page.request.get(`/api/rounds/${s.roundId}`);
  expect((await response.json()).question).toMatchObject({ correctOption: null, orderingItems: JSON.stringify(["India", "Nepal", "China", "Japan"]) });
  for (const picks of ["AA", "AE", ""]) {
    await expect(submitAnswer(s.roundId, me.leaguePlayerId, { selectedOption: picks, questionRating: 4 })).rejects.toThrow();
  }
  await submitAnswer(s.roundId, me.leaguePlayerId, { selectedOption: "A", questionRating: 4 });
  await betAndAnswer(s, friend, 3, "ABC");
  await betAndAnswer(s, other, 3, "AD");
  const results = async () => {
    const rows = await prisma.roundAnswer.findMany({ where: { roundId: s.roundId } });
    return s.others.map(p => rows.find(row => row.leaguePlayerId === p.leaguePlayerId)?.pointsWon);
  };
  expect(await results()).toEqual([5, 3, -3]);
  const admin = await playerPage(browser, s.commissioner);
  const correction = await admin.request.post(`/api/rounds/${s.roundId}/regrade`, { data: {
    question: { correctOption: "AD" }, reason: "Exercise key changes after a partial tie", notify: false,
  } });
  expect(correction.ok()).toBe(true);
  expect(await results()).toEqual([-5, -3, 3]);
});
