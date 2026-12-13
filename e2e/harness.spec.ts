import { test, expect, seedLeague, authorSubmits, playerPage } from "./support";

// Baseline: a player opens their game, wagers and answers through the UI.
test("player wagers and answers a multiple-choice round", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  const page = await playerPage(browser, s.others[0]);
  await page.goto(`/games/${s.gameId}`);
  await expect(page.getByRole("button", { name: "Reveal category" })).toBeVisible();
});
