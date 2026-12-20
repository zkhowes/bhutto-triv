import { test, expect, seedLeague, playerPage, prisma } from "./support";

test("admin entry, navigation, canceled override and immediate role revocation @desktop", async ({ browser }) => {
  const { commissioner } = await seedLeague();
  await prisma.user.update({ where: { id: commissioner.userId }, data: { isSuperAdmin: true } });
  const page = await playerPage(browser, commissioner);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByText("Played (7d)", { exact: true })).toBeVisible();
  for (const name of ["leagues","players","commissioners","games","rounds","questions","Monk review","test","notifications"]) {
    const tab = page.getByRole("button", { name, exact: true }).first();
    await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed", "true");
  }
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "Force All to None" }).click();
  await expect(page.getByRole("button", { name: "Commissioner Specified" })).toBeDisabled();
  await prisma.user.update({ where: { id: commissioner.userId }, data: { isSuperAdmin: false } });
  expect((await page.request.get("/api/admin")).status()).toBe(403);
  await page.reload();
  await expect(page.getByText("Access Denied")).toBeVisible();
});

test("signed out and non-admin requests cannot access admin data or actions", async ({ browser, request }) => {
  const s = await seedLeague();
  const api = (await playerPage(browser, s.commissioner)).request;
  for (const [method, path] of [
    ["GET",""],["POST",""],["GET","/games"],["GET","/global-settings"],["PUT","/global-settings"],
    ["GET","/notification-stats"],["GET","/players"],["GET","/question-reviews"],["GET","/questions"],
    ["GET","/questions/example/answers"],["DELETE","/questions/example/image"],["GET","/rounds"],
    ["GET","/search"],["GET","/timeseries"],["POST","/test-sms"],["PATCH","/leagues/example"],["DELETE","/leagues/example"],
  ]) {
    expect((await request.fetch("/api/admin"+path, { method })).status(), path).toBe(401);
    expect((await api.fetch("/api/admin"+path, { method })).status(), path).toBe(403);
  }
});

test("dashboard retries a failed overview and counts only opened sent messages", async ({ browser }) => {
  const s = await seedLeague();
  const userId = s.author.userId;
  await prisma.user.update({ where: { id: userId }, data: { isSuperAdmin: true } });
  const type = "fixture-" + s.leagueId;
  await prisma.notification.createMany({ data: ["sent","sent","failed",null].map((smsStatus, index) => ({
    userId, leagueId: s.leagueId, type, title: "Fixture", message: "", smsStatus, clickedAt: new Date(), archived: index === 0,
  })) });
  const page = await playerPage(browser, s.author);
  await page.route("**/api/admin?*", route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/admin");
  await page.getByRole("button", { name: "Retry" }).click();
  await page.getByRole("button", { name: "notifications", exact: true }).first().click();
  const row = page.getByRole("table", { name: "Notifications by type" }).getByRole("row").filter({ hasText: type });
  await expect(row).toContainText("2 · 1 recipients · 1 failed");
  const res = await page.request.put("/api/admin/global-settings", { data: { notificationOverride: "commissioner" } });
  expect(res.ok()).toBeTruthy();
  expect(await prisma.adminAuditLog.findFirst({ where: { adminId: userId } })).toMatchObject({ action: "sms_override", outcome: "succeeded" });
});

test("older Monk decisions, multi-league commissioners and guarded actions", async ({ browser }) => {
  const s = await seedLeague();
  const other = await seedLeague();
  const userId = s.commissioner.userId;
  await prisma.user.update({ where: { id: userId }, data: { isSuperAdmin: true } });
  await prisma.leaguePlayer.create({ data: { userId, leagueId: other.leagueId, role: "commissioner" } });
  const { authorSubmits } = await import("./support");
  await authorSubmits(s);
  await authorSubmits(other);
  const q = await prisma.question.findUniqueOrThrow({ where: { roundId: s.roundId } });
  const newer = await prisma.question.findUniqueOrThrow({ where: { roundId: other.roundId } });
  await prisma.questionReviewLog.createMany({ data: Array.from({ length: 205 }, () => ({
    questionId: newer.id, questionText: "Newer", format: "multiple_choice", category: "Test",
    beforeJson: "{}", afterJson: "{}", changed: false, modelUsed: "fixture", status: "ok", latencyMs: 1,
  })) });
  const api = (await playerPage(browser, s.commissioner)).request;
  const overview = await (await api.get("/api/admin")).json();
  expect(overview.commissioners).toContainEqual(expect.objectContaining({ id: userId, leagueCount: 2 }));
  const logs = await (await api.get("/api/admin/question-reviews?ids=" + q.id)).json();
  expect(logs.logs).toMatchObject([{ questionId: q.id }]);
  const path = "/api/admin/leagues/" + s.leagueId;
  expect((await api.patch(path, { data: { name: "Renamed" } })).ok()).toBeTruthy();
  expect((await api.delete(path, { data: { name: "Wrong" } })).status()).toBe(409);
  expect(await prisma.league.findUnique({ where: { id: s.leagueId } })).toMatchObject({ name: "Renamed" });
  const preview = await api.post("/api/admin/test-sms", { data: { type: "at_bat", to: "5550100", preview: true } });
  expect(await preview.json()).toMatchObject({ masked: "•••0100", message: expect.stringContaining("[TEST]") });
  expect(await prisma.adminAuditLog.count({ where: { adminId: userId, action: "test_sms" } })).toBe(0);
});
