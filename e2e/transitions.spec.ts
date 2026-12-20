import { test, expect, seedLeague, playerPage, playGame, prisma } from "./support";
import { throwFlag } from "../src/lib/game-engine";

const shot = (name: string) => `test-results/shots/${test.info().project.name}-${name}.png`;

// Between rounds is covered in round.spec.ts. These are the bigger seams:
// the end of a game, the start of the next, and the end of a season.

test("end of game: final standings, the season so far, last round with its flag, then the next game @desktop", async ({ browser }) => {
  const s = await seedLeague(3, { gamesPerSeason: 3 });
  const { author: lastAuthor } = await playGame(s);
  // A player who can still challenge the last question: not its author, not the commissioner.
  const viewer = [s.author, ...s.others].find((p) => p.leaguePlayerId !== lastAuthor.leaguePlayerId && p.leaguePlayerId !== s.commissioner.leaguePlayerId);
  test.skip(!viewer, "the commissioner asked the last question and is the only other player");
  const page = await playerPage(browser, viewer!);
  await page.goto(`/games/${s.gameId}`);

  // What just happened, then where everyone stands, then what's next.
  const final = page.getByRole("region", { name: "Game final" });
  await expect(final.getByRole("heading", { name: "Game 1 final" })).toBeVisible();
  await expect(final.getByRole("listitem")).toHaveCount(3);
  await expect(final.getByLabel("Winner")).toBeVisible();
  await expect(final.getByText(/^\+\d+ season$/).first()).toBeVisible();
  // My result on the last round is the change on my row.
  await expect(final.getByRole("listitem").filter({ hasText: "(you)" }).getByText(/^[+−]\d+$/)).toBeVisible();
  const season = page.getByRole("region", { name: "Season standings" });
  await expect(season.getByText("Season points after 1 of 3 games")).toBeVisible();
  await expect(page.getByText("Game 2 starts when the commissioner starts it.")).toBeVisible();

  // The last question, its answer and the flag are all still here.
  const recap = page.locator('[data-stage="recap"]');
  await expect(recap.locator("[data-answer-key]")).toContainText("Bhutan");
  const flag = recap.getByRole("button", { name: "Throw a flag" });
  await flag.click();
  const objection = page.getByRole("dialog", { name: "Throw a flag" });
  await expect(objection.getByLabel("Your objection")).toBeFocused();
  await expect(objection.getByRole("button", { name: "Throw flag" })).toBeDisabled();
  await objection.getByRole("button", { name: "Cancel" }).click();
  await expect(flag).toBeFocused();
  expect((await final.boundingBox())!.y).toBeLessThan((await recap.boundingBox())!.y);
  // No result card with the progress flags, and no commissioner tools for a player.
  await expect(page.locator("[data-result]")).toHaveCount(0);
  for (const tool of [/Edit Grades/, /Edit Answer Key/, /Start game 2/]) await expect(page.getByText(tool)).toHaveCount(0);
  await page.screenshot({ path: shot("game-over"), fullPage: true, animations: "disabled" });

  // The commissioner starts the next game from here and lands in it.
  const commish = await playerPage(browser, s.commissioner);
  await commish.goto(`/games/${s.gameId}`);
  await commish.getByRole("button", { name: /Edit Answer Key/ }).click();
  const regrade = commish.getByRole("dialog", { name: "Fix the answer key" });
  await expect(regrade.getByRole("button", { name: "Apply regrade" })).toBeDisabled();
  await regrade.getByRole("button", { name: "Cancel" }).click();
  await expect(regrade).toHaveCount(0);
  await commish.getByRole("button", { name: "Start game 2" }).click();
  await commish.waitForURL((url) => !url.pathname.endsWith(s.gameId));
  await expect(commish.getByRole("region", { name: "Game final" }).getByRole("heading", { name: "Game 1 final" })).toBeVisible();
  await expect(commish.getByRole("region", { name: "Season standings" })).toBeVisible();
  await expect(commish.getByText("Last round of game 1")).toBeVisible();
  await commish.screenshot({ path: shot("next-game"), fullPage: true, animations: "disabled" });

  // Play has moved on, so the old game's last round can't be challenged now.
  await page.reload();
  await expect(page.getByRole("link", { name: "Go to game 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Throw a flag" })).toHaveCount(0);
});

test("end of season: the champion, the Hall of Fame, and the last question can still be challenged", async ({ browser }) => {
  const s = await seedLeague(3, { gamesPerSeason: 1 });
  const { author: lastAuthor, roundId } = await playGame(s);
  const viewer = [s.author, ...s.others].find((p) => p.leaguePlayerId !== lastAuthor.leaguePlayerId)!;
  const page = await playerPage(browser, viewer);
  await page.goto(`/games/${s.gameId}`);
  const season = page.getByRole("region", { name: "Season standings" });
  await expect(season.getByRole("heading", { name: "Season 1 champion" })).toBeVisible();
  await expect(season.getByLabel("Winner")).toBeVisible();
  await expect(season.getByRole("link", { name: "Hall of Fame" })).toBeVisible();
  await expect(page.locator('[data-stage="recap"]').getByRole("button", { name: "Throw a flag" })).toBeVisible();
  await page.screenshot({ path: shot("season-over"), fullPage: true, animations: "disabled" });

  // A pending flag on the final round holds the next season until it's settled.
  await throwFlag(roundId, viewer.leaguePlayerId, "The key is wrong");
  const commish = await playerPage(browser, s.commissioner);
  const blocked = await commish.request.post(`/api/leagues/${s.leagueId}/start`);
  expect(blocked.status()).toBe(400);
  expect((await blocked.json()).error).toMatch(/flag/i);
});

test("in a test league, acting as a fake player hides commissioner tools", async ({ browser }) => {
  const s = await seedLeague(3, { gamesPerSeason: 3 });
  await prisma.league.update({ where: { id: s.leagueId }, data: { type: "test" } });
  // The commissioner plays the fake players with ?actAs.
  const fake = [s.author, ...s.others].find((p) => p.leaguePlayerId !== s.commissioner.leaguePlayerId)!;
  await playGame(s);
  await prisma.leaguePlayer.update({ where: { id: fake.leaguePlayerId }, data: { isFake: true, fakeNickname: "Yeshi" } });
  const page = await playerPage(browser, s.commissioner);
  await page.goto(`/games/${s.gameId}?actAs=${fake.leaguePlayerId}`);
  await expect(page.getByRole("region", { name: "Game final" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Edit Answer Key/ })).toHaveCount(0);
  await page.goto(`/games/${s.gameId}`);
  await expect(page.getByRole("button", { name: /Edit Answer Key/ })).toBeVisible();
});
