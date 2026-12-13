import { test, expect, seedLeague, playerPage, authorSubmits } from "./support";

test("home leads with what each league needs from me @desktop", async ({ browser }) => {
  const s = await seedLeague(3);
  const page = await playerPage(browser, s.author);
  await page.goto("/dashboard");
  await expect(page.getByText("One league needs you.")).toBeVisible();
  const tile = page.getByRole("list", { name: "Your leagues" }).getByRole("link");
  await expect(tile).toContainText("Your turn to ask");
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-home-ask.png`, fullPage: true, animations: "disabled" });
  await tile.click();
  await expect(page.getByText("Your turn to ask").first()).toBeVisible();

  await authorSubmits(s);
  const other = await playerPage(browser, s.others[0]);
  await other.goto("/dashboard");
  const otherTile = other.getByRole("list", { name: "Your leagues" }).getByRole("link");
  await expect(otherTile).toContainText("A question is waiting");
  await expect(otherTile).toContainText("Wager");
  await other.screenshot({ path: `test-results/shots/${test.info().project.name}-home-wager.png`, fullPage: true, animations: "disabled" });
  await otherTile.click();
  await expect(other.getByRole("button", { name: "Reveal category" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByText("Nothing needs you right now.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your leagues" })).toContainText("Waiting on answers");
});

test("a new player sees how to join first", async ({ browser }) => {
  const s = await seedLeague(2);
  await (await import("./support")).prisma.leaguePlayer.deleteMany({ where: { userId: s.others[0].userId } });
  const page = await playerPage(browser, s.others[0]);
  await page.goto("/dashboard");
  await expect(page.getByLabel("Invite code")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a new league" })).toBeVisible();
});
