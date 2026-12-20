import { test, expect, seedLeague, playerPage, prisma, playGame } from "./support";

test("returning player discovers all three features once @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const player = s.others[0];
  await prisma.user.update({ where: { id: player.userId }, data: {
    createdAt: new Date("2026-01-01"), lastSeenWhatsNew: new Date("2026-05-01"),
  } });
  const page = await playerPage(browser, player);
  await page.goto("/dashboard");
  const modal = page.getByRole("dialog", { name: /what.s new/i });
  for (const feature of [/back a friend/i, /select all that apply/i, /monkdom/i]) await expect(modal).toContainText(feature);
  const saved = page.waitForResponse(r => r.url().endsWith("/api/users/whats-new") && r.request().method() === "POST");
  await modal.getByRole("button", { name: "Got it" }).click();
  expect((await saved).ok()).toBe(true);
  const checked = page.waitForResponse(r => r.url().endsWith("/api/users/whats-new"));
  await page.reload();
  expect(await (await checked).json()).toMatchObject({ show: false });
  await expect(modal).toHaveCount(0);
});

test("my climb counts a completed game once, including authorship and correct answers @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const page = await playerPage(browser, s.author);
  await page.goto("/dashboard");
  const path = page.getByRole("region", { name: /monkdom/i });
  await expect(path).toContainText("Trailhead");
  await playGame(s);
  // playRound credits the first non-author. The first author then wins both remaining rounds.
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(path).toContainText(/6\s*\/\s*10/);
    await expect(path).toContainText("Pilgrim");
  }
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-climb.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const other = await playerPage(browser, s.others[1]);
  await other.goto("/dashboard");
  await expect(other.getByRole("region", { name: /monkdom/i })).toContainText(/4\s*\/\s*10/);
});

test("club ratings can change my climb and coaching without changing standings", async ({ browser }) => {
  const s = await seedLeague(3);
  await playGame(s);
  const player = s.others[1];
  const round = await prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, atBatPlayerId: player.leaguePlayerId } });
  // This player got no questions right. A one-star average makes the game a net loss.
  await prisma.roundAnswer.updateMany({ where: { roundId: round.id }, data: { questionRating: 1 } });
  const before = await prisma.gamePlayerState.findMany({ where: { gameId: s.gameId }, orderBy: { id: "asc" } });
  const page = await playerPage(browser, player);
  await page.goto("/dashboard");
  const path = page.getByRole("region", { name: /monkdom/i });
  await expect(path).toContainText(/0\s*\/\s*10/);
  await expect(path).toContainText(/question/i);
  const low = await path.innerText();
  await prisma.roundAnswer.updateMany({ where: { roundId: round.id }, data: { questionRating: 5 } });
  await page.reload();
  await expect(path).toContainText(/4\s*\/\s*10/);
  expect(await path.innerText()).not.toEqual(low);
  expect(await prisma.gamePlayerState.findMany({ where: { gameId: s.gameId }, orderBy: { id: "asc" } })).toEqual(before);
});

test("a flag counts for the challenger even after the round is cancelled", async ({ browser }) => {
  const s = await seedLeague(3);
  await playGame(s);
  const player = s.others[1];
  const flag = await prisma.flagReview.create({ data: {
    roundId: s.roundId, gameId: s.gameId, flaggedById: player.leaguePlayerId,
    objection: "Ambiguous choices", status: "disagreed", resolvedAt: new Date(),
  } });
  const page = await playerPage(browser, player);
  await page.goto("/dashboard");
  const path = page.getByRole("region", { name: /monkdom/i });
  await expect(path).toContainText(/1\s*\/\s*10/);
  await prisma.flagReview.update({ where: { id: flag.id }, data: { status: "agreed" } });
  await prisma.round.update({ where: { id: s.roundId }, data: { status: "cancelled", isCancelled: true } });
  await page.reload();
  await expect(path).toContainText(/7\s*\/\s*10/);
  const author = await playerPage(browser, s.author);
  await author.goto("/dashboard");
  await expect(author.getByRole("region", { name: /monkdom/i })).toContainText(/3\s*\/\s*10/);
});
