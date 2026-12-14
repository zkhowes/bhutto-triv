import { test, expect, seedLeague, authorSubmits, playerPage, betAndAnswer, prisma, authorOf } from "./support";

const shot = (name: string) => `test-results/shots/${test.info().project.name}-${name}.png`;

test("reveal, wager, answer, wait, then see the result @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  const [me, other] = s.others;
  const page = await playerPage(browser, me);
  await page.goto(`/games/${s.gameId}`);

  const trail = page.getByRole("list", { name: "Round progress" });
  await expect(trail.locator('[aria-current="step"]')).toHaveText("Wager");
  // The category is veiled until the player reveals it or wagers blind.
  await expect(page.getByRole("img", { name: "Hidden category" })).toBeVisible();
  await expect(page.getByText("Geography")).toHaveCount(0);
  await expect(page.getByRole("slider", { name: "Wager" })).toHaveCount(0);
  await page.screenshot({ path: shot("round-1-choose"), fullPage: true });

  await page.getByRole("button", { name: "Reveal category" }).click();
  await expect(page.getByText("Geography")).toBeVisible();
  await page.getByRole("group", { name: "Quick wagers" }).getByRole("button", { name: "Half" }).click();
  await page.screenshot({ path: shot("round-2-wager"), fullPage: true });
  await page.getByRole("button", { name: "Wager 10" }).click();

  await expect(trail.locator('[aria-current="step"]')).toHaveText("Answer");
  await expect(page.getByText(/Jomolhari/)).toBeVisible();
  const lock = page.getByRole("button", { name: "Lock in answer" });
  await expect(lock).toBeDisabled();
  await page.getByRole("radio", { name: /Bhutan/ }).click();
  // Every answer carries a rating.
  await expect(lock).toBeDisabled();
  await page.getByRole("button", { name: "Rate 4 of 5 stars" }).click();
  await page.screenshot({ path: shot("round-3-answer"), fullPage: true });
  await lock.click();

  await expect(page.getByText("Locked in")).toBeVisible();
  await expect(page.getByText(`Waiting on ${other.nickname}`)).toBeVisible();
  await page.screenshot({ path: shot("round-4-waiting"), fullPage: true });

  await betAndAnswer(s, other, 3, "A");
  await page.reload();
  // The round closed and the game moved on; the result leads while it's someone else's turn.
  await expect(page.getByText("You got it")).toBeVisible();
  const next = await authorOf(s, 2);
  if (next.leaguePlayerId !== me.leaguePlayerId) await expect(page.getByText(`${next.nickname} is asking`)).toBeVisible();
  await expect(page.locator("[data-result]").getByText("+10", { exact: true })).toBeVisible();
  await page.screenshot({ path: shot("round-5-result"), fullPage: true });

  // Copy the players asked us to drop never appears.
  for (const gone of [/Pace target reached/, /Bet is locked/, /Choose your wager/, /Right: \+/, /Mystery category/]) {
    await expect(page.getByText(gone)).toHaveCount(0);
  }
});

test("go blind for double the win", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  const page = await playerPage(browser, s.others[0]);
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: "Go blind ×2" }).click();
  await expect(page.getByText(/Win \d+/)).toBeVisible();
  await expect(page.getByText(/lose \d+/)).toBeVisible();
  await page.screenshot({ path: shot("blind"), fullPage: true });
  await page.getByRole("button", { name: "Confirm blind wager" }).click();
  await expect(page.getByRole("button", { name: "Lock in answer" })).toBeVisible();
  await expect(page.getByText("blind wager", { exact: true })).toBeVisible();
  const answer = await prisma.roundAnswer.findFirstOrThrow({ where: { roundId: s.roundId, leaguePlayerId: s.others[0].leaguePlayerId } });
  expect(answer.isBlindBet).toBe(true);
});

test("closest guess and ordering answers by touch", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s, {
    category: "Geography", questionText: "How tall is Gangkhar Puensum, Bhutan's highest peak?",
    answerFormat: "price_is_right", correctAnswer: "7570", correctAnswerUnit: "meters",
  });
  const page = await playerPage(browser, s.others[0]);
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: "Reveal category" }).click();
  await page.getByRole("button", { name: /^Wager/ }).click();
  await page.getByLabel(/Your guess, in meters/).fill("7500");
  await page.getByRole("button", { name: "Rate 3 of 5 stars" }).click();
  await page.getByRole("button", { name: "Lock in answer" }).click();
  await expect(page.getByText("Locked in")).toBeVisible();

  const s2 = await seedLeague(3);
  await authorSubmits(s2, {
    category: "Geography", questionText: "Order these peaks from tallest to shortest",
    answerFormat: "ordering", orderingItems: ["Everest", "K2", "Kangchenjunga"], orderingCorrectOrder: [1, 2, 3],
    orderingDirection: "tallest to shortest", orderingItemValues: [8849, 8611, 8586],
  });
  const page2 = await playerPage(browser, s2.others[0]);
  await page2.goto(`/games/${s2.gameId}`);
  await page2.getByRole("button", { name: "Reveal category" }).click();
  await page2.getByRole("button", { name: /^Wager/ }).click();
  await expect(page2.getByText("Order these, tallest to shortest.")).toBeVisible();
  await page2.getByRole("button", { name: /Move .* down/ }).first().click();
  await page2.getByRole("button", { name: "Rate 5 of 5 stars" }).click();
  await page2.screenshot({ path: shot("ordering"), fullPage: true });
  await page2.getByRole("button", { name: "Lock in answer" }).click();
  await expect(page2.getByText("Locked in")).toBeVisible();
});

test("between rounds: the score and last round's fact until the next question", async ({ browser }) => {
  const s = await seedLeague(3);
  await authorSubmits(s);
  // Play as whoever is not asking next, so the round ends between turns.
  const next = await authorOf(s, 2);
  const me = s.others.find((p) => p.leaguePlayerId !== next.leaguePlayerId)!;
  const other = s.others.find((p) => p !== me)!;
  await betAndAnswer(s, other, 3, "A");
  const page = await playerPage(browser, me);
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: "Reveal category" }).click();
  await page.getByRole("button", { name: /^Wager/ }).click();
  await page.getByRole("radio", { name: /Bhutan/ }).click();
  await page.getByRole("button", { name: "Rate 5 of 5 stars" }).click();
  const answered = page.waitForResponse((r) => r.url().includes("/answer") && r.ok());
  await page.getByRole("button", { name: "Lock in answer" }).click();
  await answered;
  await page.reload();
  await expect(page.getByText("You got it")).toBeVisible();

  await expect(page.getByRole("region", { name: "Game score" })).toBeVisible();
  const score = page.getByRole("region", { name: "Game score" });
  await expect(score.getByRole("listitem")).toHaveCount(3);
  await expect(score.getByRole("listitem").first()).toContainText(me.nickname);

  // The fact arrives after the response; it shows on the next load.
  await expect.poll(async () => {
    await page.reload();
    await page.locator('[data-stage="recap"]').waitFor();
    return page.getByRole("complementary", { name: "Did you know?" }).count();
  }, { timeout: 15000 }).toBe(1);
  const recap = page.locator('[data-stage="recap"]');
  await expect(recap.locator("[data-answer-key]")).toContainText("Bhutan");
  await page.screenshot({ path: shot("between-rounds"), fullPage: true });
});
