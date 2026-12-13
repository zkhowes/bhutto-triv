import { test, expect, seedLeague, playerPage, playRound } from "./support";

test("season page shows the game, standings, and the way back in @desktop", async ({ browser }) => {
  const s = await seedLeague(4);
  await playRound(s, 1);
  const page = await playerPage(browser, s.others[0]);
  await page.goto(`/leagues/${s.leagueId}`);
  const game = page.getByRole("region", { name: "Current game" });
  await expect(game.getByRole("heading", { name: "Season 1, game 1" })).toBeVisible();
  await expect(game.getByRole("link", { name: "Round 1, played" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Leading this game" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("Season points are handed out when each game ends.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Hall of Fame" })).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-season.png`, fullPage: true, animations: "disabled" });
  await game.getByRole("link", { name: "Go to the game" }).click();
  await expect(page).toHaveURL(new RegExp(`/games/${s.gameId}`));
  await expect(page.getByRole("navigation", { name: "Game" })).toBeVisible();
});
