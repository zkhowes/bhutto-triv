import { test, expect, seedLeague, playerPage, prisma, playRound } from "./support";

test("make a question between turns, save it, queue it for my next turn @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const me = s.others[0];
  const page = await playerPage(browser, me);
  await page.goto("/questions/workshop");
  await expect(page.getByRole("heading", { name: "Questions" })).toBeVisible();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();

  await page.getByRole("button", { name: /Brainstorm with AI/ }).click();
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
