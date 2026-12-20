import type { Locator } from "@playwright/test";
import { test, expect, seedLeague, playerPage, prisma } from "./support";

// The asker's turn, done the way a player does it: one tile, one flow, one question asked.

// Assert the player-facing contract independently of the server's format list.
// A duplicate or a missing format must fail even when the card count is right.
async function expectAllFormats(ideas: Locator, timeout = 10_000) {
  await expect(ideas.getByRole("button")).toHaveCount(4, { timeout });
  for (const label of ["Multiple choice", "Closest guess", "Put in order", "Select all that apply"]) {
    await expect(ideas.getByRole("button").filter({ hasText: label })).toHaveCount(1);
  }
}

async function askerPage(browser: Parameters<typeof playerPage>[0]) {
  const s = await seedLeague(3);
  const page = await playerPage(browser, s.author);
  await page.goto(`/games/${s.gameId}`);
  await expect(page.getByText("Your turn to ask")).toBeVisible();
  return { s, page };
}

async function asked(roundId: string) {
  const round = await prisma.round.findUniqueOrThrow({ where: { id: roundId }, include: { question: true } });
  return round;
}

test("write your own closest guess, one step at a time @desktop", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-ask-1-start.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: /Write your own/ }).click();
  await page.getByRole("button", { name: /Closest guess/ }).click();

  const next = page.getByRole("button", { name: "Next" });
  await expect(next).toBeDisabled();
  await page.getByLabel("Ask it").fill("How tall is Jomolhari, in meters?");
  await next.click();
  await page.getByLabel("Answer", { exact: true }).fill("7326");
  await page.getByLabel("Unit").fill("meters");
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-ask-2-answer.png`, fullPage: true, animations: "disabled" });
  await next.click();
  await page.getByRole("radio", { name: "Geography" }).click();
  await page.getByRole("button", { name: "Preview" }).click();

  await expect(page.getByText("Ready to ask?")).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-ask-3-preview.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();

  const round = await asked(s.roundId);
  expect(round.status).toBe("question_submitted");
  expect(round.question).toMatchObject({ answerFormat: "price_is_right", correctAnswer: "7326", correctAnswerUnit: "meters", category: "Geography" });
});

test("brainstorm: pick none, then build an ordering question from an idea @desktop", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByRole("button", { name: "The Himalayas" }).click();

  const ideas = page.getByRole("list", { name: "Ideas" });
  await expectAllFormats(ideas.last());
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-brainstorm-1-ideas.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "More obscure" }).click();
  await expect(page.getByText("None of these. More obscure.")).toBeVisible();
  await expect(ideas).toHaveCount(2);
  await expectAllFormats(ideas.last());

  await ideas.last().getByRole("button", { name: /Order the four highest peaks/ }).click();
  await expect(page.getByText("Ready to ask?")).toBeVisible();
  await expect(page.getByText("Everest")).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-brainstorm-2-preview.png`, fullPage: true, animations: "disabled" });

  // The conversation is still there to go back to.
  await page.getByRole("button", { name: "Back to ideas" }).click();
  await expect(ideas).toHaveCount(2);
  await expect(ideas.last().getByRole("button", { name: /Order the four highest peaks/ })).toBeDisabled();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await expect(ideas).toHaveCount(2);
});

test("brainstormed question can be asked as is", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByLabel("Topic").fill("Bhutan");
  await page.getByRole("button", { name: "Go" }).click();
  await page.getByRole("list", { name: "Ideas" }).getByRole("button", { name: /Which country/ }).click();
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  const round = await asked(s.roundId);
  expect(round.question).toMatchObject({ answerFormat: "multiple_choice", correctOption: "B" });
});

test("pick a saved question from the library", async ({ browser }) => {
  const s = await seedLeague(3);
  await prisma.questionDraft.create({ data: {
    userId: s.author.userId, category: "History", answerFormat: "ordering",
    questionText: "Order these Bhutanese kings by reign, earliest first",
    orderingItems: JSON.stringify(["Jigme Wangchuck", "Ugyen Wangchuck", "Jigme Dorji Wangchuck"]),
    orderingCorrectOrder: JSON.stringify([2, 1, 3]),
    orderingItemValues: JSON.stringify([1926, 1907, 1952]),
    orderingDirection: "earliest to latest",
  } });
  const page = await playerPage(browser, s.author);
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: /Pick from your library/ }).click();
  await page.getByRole("button", { name: /Bhutanese kings/ }).click();
  await expect(page.getByText("Ready to ask?")).toBeVisible();
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  const round = await asked(s.roundId);
  expect(JSON.parse(round.question!.orderingItems!)).toEqual(["Ugyen Wangchuck", "Jigme Wangchuck", "Jigme Dorji Wangchuck"]);
});

test("brainstorm with the real model @live", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByRole("button", { name: "The Himalayas" }).click();
  const ideas = page.getByRole("list", { name: "Ideas" });
  await expectAllFormats(ideas, 20_000);
  const build = page.waitForResponse(r => r.url().endsWith("/api/questions/brainstorm/build"));
  await ideas.getByRole("button", { name: /Select all that apply/ }).click();
  const response = await build;
  expect(response.status(), "The real model must build a playable Select All question").toBe(200);
  await expect(page.getByText("Ready to ask?")).toBeVisible({ timeout: 30_000 });
  const preview = page.getByRole("figure", { name: "Question preview" });
  const count = await preview.getByRole("listitem").count();
  expect(count).toBeGreaterThanOrEqual(4);
  expect(count).toBeLessThanOrEqual(6);
  // A valid draft can still get an editorial suggestion. Keep the original in this disposable league.
  await expect(page.getByText(/^(Answer matches|Check the answer|Check the question|Answer unconfirmed)$/)).toBeVisible({ timeout: 25_000 });
  const keep = page.getByRole("button", { name: "Keep my version" });
  if (await keep.isVisible()) await keep.click();
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible({ timeout: 30_000 });
  const { question, status } = await asked(s.roundId);
  expect(status).toBe("question_submitted");
  expect(question?.answerFormat).toBe("multi_select");
  expect(question?.correctOption).toMatch(/^[A-F]{2,5}$/);
});

test("manual ordering uses the listed order without values @desktop", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.getByRole("button", { name: /Write your own/ }).click();
  await page.getByRole("button", { name: /Put in order/ }).click();
  const next = page.getByRole("button", { name: "Next" });
  await page.getByLabel("Ask it").fill("Rank these mountains by elevation above sea level.");
  await next.click();
  await page.getByLabel("Order", { exact: true }).selectOption("tallest to shortest");
  await page.getByLabel("Item 1").fill("Everest");
  await page.getByLabel("Item 2").fill("K2");
  await page.getByLabel("Item 3").fill(" k2 ");
  await expect(next).toBeDisabled();
  await expect(page.getByText(/appears twice/)).toBeVisible();
  await page.getByLabel("Item 3").fill("Kangchenjunga");
  await next.click();
  await page.getByRole("radio", { name: "Geography" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect((await asked(s.roundId)).question).toMatchObject({ orderingCorrectOrder: "[1,2,3]", orderingItemValues: null });
});

test("Monk checks an inverted order before asking and applies it once @desktop", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const right = ["Everest", "K2", "Kangchenjunga"];
  let checks = 0;
  await page.route("**/api/questions/draft-review", async route => {
    checks++;
    await pending;
    await route.fulfill({ json: { receipt: null, finding: {
      kind: "disagreement", suggestedOrder: right, note: "Everest → K2 → Kangchenjunga",
      wording: "Elevation gives each peak a clear rank.", difficulty: "Medium", quip: "My monastery just moved up two places.",
    } } });
  });
  await page.getByRole("button", { name: /Write your own/ }).click();
  await page.getByRole("button", { name: /Put in order/ }).click();
  const next = page.getByRole("button", { name: "Next" });
  await page.getByLabel("Ask it").fill("Rank these mountains by elevation above sea level.");
  await next.click();
  await page.getByLabel("Order", { exact: true }).selectOption("tallest to shortest");
  for (const [i, item] of [...right].reverse().entries()) await page.getByLabel(`Item ${i + 1}`).fill(item);
  await next.click();
  await page.getByRole("radio", { name: "Geography" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  const ask = page.getByRole("button", { name: "Ask this question" });
  await expect(page.getByText(/Monk is checking/)).toBeVisible();
  await expect(ask).toBeDisabled();
  release();
  await expect(page.getByText("My monastery just moved up two places.")).toBeVisible();
  await expect(page.getByText(/Elevation gives/)).toBeVisible();
  await expect(page.getByText(/Medium/)).toBeVisible();
  await expect(ask).toBeDisabled();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-monk-review.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Use the Monk’s order" }).click();
  await ask.click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect(checks).toBe(1);
  expect(JSON.parse((await asked(s.roundId)).question!.orderingItems!)).toEqual(right);
});

test("taking the Monk's changes rewords the question and sends it back for a check", async ({ browser }) => {
  const s = await seedLeague();
  await prisma.questionDraft.create({ data: { userId: s.author.userId, category: "Geography", answerFormat: "free_text",
    questionText: "What is the biggest country?", correctAnswer: "Russia" } });
  const page = await playerPage(browser, s.author);
  const revised = "What is the largest country in the world by land area?";
  const seen: string[] = [];
  await page.route("**/api/questions/draft-review", route => {
    const text = route.request().postDataJSON().questionText;
    seen.push(text);
    return route.fulfill({ json: { receipt: null, finding: text === revised
      ? { kind: "clear", note: "The Monk’s answer matches.", wording: "Land area gives one answer." }
      : { kind: "ambiguity", note: "Biggest could mean area or population.", wording: "Say which measure you mean.", revisedText: revised } } });
  });
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: /Pick from your library/ }).click();
  await page.getByRole("button", { name: /biggest country/ }).click();
  const ask = page.getByRole("button", { name: "Ask this question" });
  await expect(page.getByText(revised)).toBeVisible();
  await expect(ask).toBeDisabled();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-monk-changes.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Take the Monk’s changes" }).click();
  await expect(page.getByText("Answer matches", { exact: true })).toBeVisible();
  await ask.click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect(seen).toEqual(["What is the biggest country?", revised]);
  expect((await asked(s.roundId)).question).toMatchObject({ questionText: revised, correctAnswer: "Russia" });
});

test("an unavailable Monk requires an explicit choice and preserves the author's key", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.route("**/api/questions/draft-review", route => route.fulfill({ status: 503, json: {} }));
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByLabel("Topic").fill("Bhutan");
  await page.getByRole("button", { name: "Go" }).click();
  await page.getByRole("list", { name: "Ideas" }).getByRole("button", { name: /Which country/ }).click();
  const ask = page.getByRole("button", { name: "Ask this question" });
  await expect(page.getByText(/couldn’t check/)).toBeVisible();
  await expect(ask).toBeDisabled();
  await page.getByRole("button", { name: "Continue without review" }).click();
  await ask.click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect((await asked(s.roundId)).question?.correctOption).toBe("B");
});

test("picture picker covers the viewport and resets on dismissal @desktop", async ({ browser }) => {
  const { page } = await askerPage(browser);
  await page.route("**/api/images/search", route => route.fulfill({ json: { sources: [] } }));
  await page.getByRole("button", { name: /Write your own/ }).click();
  await page.getByRole("button", { name: /Closest guess/ }).click();
  const opener = page.getByRole("button", { name: /Add a picture/ });
  await opener.click();
  const picker = page.getByRole("dialog", { name: "Add a picture" });
  await picker.getByRole("button", { name: "Paste a link" }).click();
  await picker.getByLabel("Picture link").fill("https://example.com/photo.jpg");
  expect(await picker.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(picker).toBeVisible();
  await expect(picker.getByLabel("Picture link")).toHaveCount(0);
  await picker.click({ position: { x: 5, y: 5 } });
  await expect(picker).toHaveCount(0);
});

test("Escape dismisses one announcement at a time and keeps the page locked", async ({ browser }) => {
  const s = await seedLeague(3);
  const page = await playerPage(browser, s.author);
  await page.route("**/api/users/whats-new", route => route.fulfill({ json: { show: true } }));
  await page.route("**/api/notifications/list?unread=true", route => route.fulfill({
    json: { notifications: [{ id: "rule", type: "auto_skip_enabled", leagueId: s.leagueId, isRead: false }], total: 1 },
  }));
  await page.route("**/api/notifications/click/rule", route => route.fulfill({ json: {} }));
  await page.goto(`/games/${s.gameId}`);
  const overlays = page.locator("dialog[open]");
  await expect(overlays).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(overlays).toHaveCount(1);
  await expect(page.locator("html")).toHaveCSS("overflow", "hidden");
  await page.keyboard.press("Escape");
  await expect(overlays).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
});

test("Monk checks a legacy written answer before asking and the author decides", async ({ browser }) => {
  const s = await seedLeague();
  await prisma.questionDraft.create({ data: { userId: s.author.userId, category: "Geography", answerFormat: "free_text",
    questionText: "What is the capital of Bhutan?", correctAnswer: "Paris", acceptableAnswers: '["City of Light"]' } });
  const page = await playerPage(browser, s.author);
  await page.route("**/api/questions/draft-review", route => route.fulfill({ json: {
    finding: { kind: "disagreement", note: "Paris is in France.", suggestedKey: "Thimphu" }, receipt: null,
  } }));
  await page.goto(`/games/${s.gameId}`);
  await page.getByRole("button", { name: /Pick from your library/ }).click();
  await page.getByRole("button", { name: /capital of Bhutan/ }).click();
  const ask = page.getByRole("button", { name: "Ask this question" });
  await expect(ask).toBeDisabled();
  await page.getByRole("button", { name: /Use Thimphu/ }).click();
  await ask.click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  expect((await asked(s.roundId)).question).toMatchObject({ correctAnswer: "Thimphu", acceptableAnswers: "[]" });
});

test("Consult the Monk builds Select All after a reroll and publishes the key @desktop", async ({ browser }) => {
  const { s, page } = await askerPage(browser);
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByRole("button", { name: "The Himalayas" }).click();
  await page.getByRole("button", { name: "None of these" }).click();
  const ideas = page.getByRole("list", { name: "Ideas" });
  await expect(ideas).toHaveCount(2);
  await expectAllFormats(ideas.last());
  await ideas.last().getByRole("button", { name: /Select all that apply/ }).click();
  const preview = page.getByRole("figure", { name: "Question preview" });
  await expect(preview).toContainText("Select all that apply");
  await expect(preview.getByRole("listitem").filter({ hasText: "✓" })).toHaveText([/Everest/, /Lhotse/]);
  await page.getByRole("button", { name: "Ask this question" }).click();
  await expect(page.getByText("Your question is live")).toBeVisible();
  const { question } = await asked(s.roundId);
  expect(question).toMatchObject({ answerFormat: "multi_select", correctOption: "AC" });
  expect(JSON.parse(question!.orderingItems!)).toEqual(["Everest", "Kilimanjaro", "Lhotse", "Denali"]);
  const player = await playerPage(browser, s.others[0]);
  await player.goto(`/games/${s.gameId}`);
  await player.getByRole("button", { name: "Reveal category" }).click();
  await player.getByRole("button", { name: /^Wager/ }).click();
  await expect(player.getByRole("checkbox")).toHaveCount(4);
  await expect(player.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("Questions lets a player edit and save the Monk's Select All idea @desktop", async ({ browser }) => {
  const s = await seedLeague();
  const page = await playerPage(browser, s.author);
  await page.goto("/questions/workshop");
  await page.getByRole("button", { name: /Consult the Monk/ }).click();
  await page.getByLabel("Topic").fill("The Himalayas");
  await page.getByRole("button", { name: "Go" }).click();
  const ideas = page.getByRole("list", { name: "Ideas" });
  await expectAllFormats(ideas);
  await ideas.getByRole("button", { name: /Select all that apply/ }).click();
  await page.getByRole("button", { name: "Edit it" }).click();
  const next = page.getByRole("button", { name: "Next" });
  await next.click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await page.getByLabel("Choice 4", { exact: true }).fill("Aconcagua");
  await next.click();
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page.getByText("Saved to your library")).toBeVisible();
  const draft = await prisma.questionDraft.findFirstOrThrow({ where: { userId: s.author.userId } });
  expect(draft).toMatchObject({ answerFormat: "multi_select", correctOption: "AC" });
  expect(JSON.parse(draft.orderingItems!)).toEqual(["Everest", "Kilimanjaro", "Lhotse", "Aconcagua"]);
});
