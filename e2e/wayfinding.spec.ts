import { test, expect, seedLeague, authorSubmits, playerPage, playRound, authorOf } from "./support";

const shot = (name: string) => `test-results/shots/${test.info().project.name}-${name}.png`;

test("scores, rounds and season are one tap from the round @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  await playRound(s, 1);
  const author2 = await authorOf(s, 2);
  const round2 = await import("./support").then(m => m.prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, number: 2 } }));
  await authorSubmits({ ...s, roundId: round2.id, author: author2 });
  const viewer = [s.author, ...s.others].find(p => p.leaguePlayerId !== author2.leaguePlayerId)!;
  const page = await playerPage(browser, viewer);
  await page.goto(`/games/${s.gameId}`);
  await expect(page.getByRole("button", { name: "Reveal category" })).toBeVisible();
  await page.screenshot({ path: shot("wager"), fullPage: true });

  const dock = page.getByRole("navigation", { name: "Game" });
  await dock.getByRole("button", { name: "Scores" }).click();
  const scores = page.getByRole("dialog", { name: "Scores" });
  await expect(scores.getByText(`${viewer.nickname} (you)`)).toBeVisible();
  await expect(scores.getByRole("link", { name: /Hall of Fame/ })).toBeVisible();
  await page.screenshot({ path: shot("scores") });
  await scores.getByRole("button", { name: "Close scores" }).click();

  await dock.getByRole("button", { name: "Rounds" }).click();
  await page.getByRole("dialog", { name: "Rounds" }).getByRole("button", { name: /Round 1/ }).click();
  await expect(page.getByRole("heading", { name: /Round 1/ })).toBeVisible();
  await page.screenshot({ path: shot("history"), fullPage: true });
  await dock.getByRole("button", { name: "Round", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Round 2/ })).toBeVisible();

  await expect(dock.getByRole("link", { name: "Season" })).toHaveAttribute("href", `/leagues/${s.leagueId}`);
});
