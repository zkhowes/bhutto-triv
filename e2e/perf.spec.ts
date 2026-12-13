import { test, expect, seedLeague, authorSubmits, playerPage } from "./support";

// Server queries are delayed 70 ms each (the Virginia→Oregon hop production
// had), so these budgets track round trips a player actually waits on.
test("wager screen is ready quickly and wagering reveals the question fast", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  const page = await playerPage(browser, s.others[0]);
  const apiCalls: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/")) apiCalls.push(new URL(r.url()).pathname); });

  const t0 = Date.now();
  await page.goto(`/games/${s.gameId}`);
  await expect(page.getByRole("slider")).toBeVisible();
  const ready = Date.now() - t0;
  const callsToReady = apiCalls.length;

  await page.getByRole("button", { name: /reveal/i }).click();
  const t1 = Date.now();
  await page.getByRole("button", { name: /^(bet|wager)/i }).click();
  await expect(page.getByText(/Jomolhari/)).toBeVisible();
  const reveal = Date.now() - t1;

  console.log(`PERF ready=${ready}ms apiCallsToReady=${callsToReady} betToQuestion=${reveal}ms calls=${JSON.stringify(apiCalls)}`);
  test.info().annotations.push({ type: "perf", description: `ready=${ready} calls=${callsToReady} reveal=${reveal}` });
  expect(ready).toBeLessThan(Number(process.env.PERF_READY_BUDGET ?? 60000));
  expect(reveal).toBeLessThan(Number(process.env.PERF_REVEAL_BUDGET ?? 60000));
});
