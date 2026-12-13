import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

const fixture = vi.hoisted(() => ({ commissioner: "", sms: vi.fn(async () => ({ success: true })) }));
vi.mock("next-auth", () => ({ getServerSession: async () => ({ user: { id: fixture.commissioner } }) }));
vi.mock("../auth", () => ({ authOptions: {} }));
vi.mock("../sms", () => ({ sendSms: fixture.sms }));

// Opt in using a local test database. Each run owns a new private schema.
const testUrl = process.env.TIMER_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("scheduled game rehearsal", () => {
  const schema = "timer_" + randomUUID().replaceAll("-", "");
  let db: PrismaClient;
  let leagueId: string;
  let roundId: string;
  let gameId: string;
  let writer: string;
  let guest: string;
  const base = "http://localhost";
  // Prisma stamps @updatedAt with the database client clock. A historical
  // fixture clock keeps newly advanced rounds outside the next stale sweep.
  const at = (s: string) => new Date("2020-12-" + s + "Z");
  const anchor = (date: Date) => db.round.update({ where: { id: roundId }, data: { updatedAt: date } });

  async function tick(date: Date) {
    vi.setSystemTime(date);
    const { GET } = await import("../../app/api/cron/notifications/route");
    const response = await GET(new NextRequest(base + "/api/cron/notifications", { headers: { "x-cron-secret": "fixture" } }));
    const data = await response.json();
    expect(response.status, JSON.stringify(data)).toBe(200);
    return data;
  }

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/timer_rehearsal")
      throw new Error("Use a local database named timer_rehearsal");
    url.searchParams.set("schema", schema);
    vi.stubEnv("DATABASE_URL", url.toString());
    vi.stubEnv("CRON_SECRET", "fixture");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("MOSIO_API_KEY", "");
    execFileSync("node_modules/.bin/prisma", ["db", "push", "--skip-generate"], { env: process.env });
    db = (await import("../prisma")).prisma;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at("12T12:00:00"));
    const host = await db.user.create({ data: { nickname: "Author", timezone: "UTC" } });
    const other = await db.user.create({ data: { nickname: "Answerer", timezone: "UTC" } });
    fixture.commissioner = host.id;
    const league = await db.league.create({ data: { name: "Timer rehearsal", inviteCode: "timer", quietHoursEnabled: false,
      players: { create: [{ userId: host.id, role: "commissioner" }, { userId: other.id }] } }, include: { players: true } });
    leagueId = league.id;
    const { initializeSeason } = await import("../game-engine");
    const seasonId = await initializeSeason(league.id);
    const round = await db.round.findFirstOrThrow({ where: { game: { seasonId }, number: 1 } });
    gameId = round.gameId;
    roundId = round.id;
    writer = round.atBatPlayerId!;
    guest = league.players.find(p => p.id !== writer)!.id;
  }, 30000);

  afterAll(async () => {
    vi.useRealTimers();
    if (db) {
      // Generated identifier only. Drop solely the private schema created above.
      await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
      await db.$disconnect();
    }
    vi.unstubAllEnvs();
  });

  it("accepts Vercel and manual credentials and rejects unauthenticated or incorrect invocations", async () => {
    const { GET } = await import("../../app/api/cron/notifications/route");
    const invoke = (headers: Record<string, string>) => GET(new NextRequest(base + "/api/cron/notifications", { headers }));
    expect((await invoke({})).status).toBe(401);
    expect((await invoke({ authorization: "Bearer wrong" })).status).toBe(401);
    expect((await invoke({ authorization: "Bearer fixture" })).status).toBe(200);
    expect((await invoke({ "x-cron-secret": "fixture" })).status).toBe(200);
  });

  it("ignores test leagues and deactivated leagues for reminders and automatic play", async () => {
    await anchor(at("10T12:00:00"));
    for (const settings of [{ isActive: true, type: "test" }, { isActive: false, type: "season" }]) {
      for (const autoSkipEnabled of [true, false]) {
        await db.league.update({ where: { id: leagueId }, data: { ...settings, autoSkipEnabled } });
        const run = await tick(at("12T12:00:00"));
        expect(run).toMatchObject({ autoSkipsPerformed: 0, staleRoundsChecked: 0, notificationsSent: 0 });
      }
    }
    await db.league.update({ where: { id: leagueId }, data: { type: "season", isActive: true, autoSkipEnabled: true } });
  });

  it("warns once, honors quiet hours and both pause modes, then skips and grades exactly once", async () => {
    await anchor(at("11T12:30:00"));
    const warnings = await Promise.all([tick(at("12T12:00:00")), tick(at("12T12:00:00"))]);
    expect(warnings.reduce((n, w) => n + (w.autoSkipWarningsSent ?? 0), 0)).toBe(1);
    expect(await db.notification.count({ where: { roundId, type: "auto_skip_warning" } })).toBe(1);

    const { POST: pause, DELETE: resume } = await import("../../app/api/rounds/[id]/pause/route");
    const params = { params: Promise.resolve({ id: roundId }) };
    expect((await pause(new NextRequest(base), params)).status).toBe(200);
    expect((await tick(at("12T17:30:00"))).autoSkipsPerformed).toBe(0);
    const resumeRequest = (mode: string) => new NextRequest(base, { method: "DELETE", body: JSON.stringify({ mode }) });
    expect((await resume(resumeRequest("preserve"), params)).status).toBe(200);
    let round = await db.round.findUniqueOrThrow({ where: { id: roundId } });
    expect(round.updatedAt).toEqual(at("11T18:00:00"));
    expect((await pause(new NextRequest(base), params)).status).toBe(200);
    expect((await resume(resumeRequest("reset"), params)).status).toBe(200);
    round = await db.round.findUniqueOrThrow({ where: { id: roundId } });
    expect(round.updatedAt).toEqual(at("12T17:30:00"));

    await db.league.update({ where: { id: leagueId }, data: { quietHoursEnabled: true } });
    await anchor(at("11T23:00:00"));
    expect((await tick(at("12T23:30:00"))).autoSkipsPerformed).toBe(0);
    expect((await tick(at("13T07:30:00"))).autoSkipsPerformed).toBe(0);
    expect((await tick(at("13T08:15:00"))).autoSkipsPerformed).toBe(1);
    expect((await tick(at("13T08:15:00"))).autoSkipsPerformed).toBe(0);
    round = await db.round.findUniqueOrThrow({ where: { id: roundId } });
    expect(round.atBatPlayerId).toBe(guest);

    const author = await db.leaguePlayer.findUniqueOrThrow({ where: { id: guest } });
    const { submitQuestion } = await import("../game-engine");
    await submitQuestion(roundId, { category: "Math", questionText: "Which number is even?", answerFormat: "multiple_choice",
      optionA: "2", optionB: "3", optionC: "5", optionD: "7", correctOption: "A", creatorUserId: author.userId, leaguePlayerId: guest });
    await anchor(at("12T09:00:00"));
    expect((await tick(at("13T08:15:00"))).autoCloseWarningsSent).toBe(1);
    expect((await tick(at("13T08:30:00"))).autoCloseWarningsSent).toBe(0);
    const closed = await Promise.all([tick(at("13T10:00:00")), tick(at("13T10:00:00"))]);
    expect(closed.reduce((n, w) => n + (w.autoClosesPerformed ?? 0), 0)).toBe(1);
    const absent = await db.roundAnswer.findFirstOrThrow({ where: { roundId, leaguePlayerId: writer } });
    expect(absent).toMatchObject({ isAbsent: true, pointsWon: -10 });
    expect(await db.gamePlayerState.findUniqueOrThrow({
      where: { gameId_leaguePlayerId: { gameId, leaguePlayerId: writer } },
    })).toMatchObject({ points: 10, skipCount: 1 });
    expect((await db.round.findUniqueOrThrow({ where: { id: roundId } })).status).toBe("graded");
  });

  it("checks quiet hours, membership, personal preferences and the global override again before sending", async () => {
    const lp = await db.leaguePlayer.findFirstOrThrow({ where: { leagueId, role: "player" } });
    await db.league.update({ where: { id: leagueId }, data: { autoSkipEnabled: false } });
    await db.user.update({ where: { id: lp.userId }, data: { phoneNumber: "15550000000" } });
    const queue = () => db.notification.create({ data: { type: "new_question", leagueId, userId: lp.userId,
      title: "Your round", message: "Fixture", smsStatus: "queued", smsScheduledFor: at("13T20:00:00") } });
    const flush = () => tick(at("14T08:00:00"));
    await queue();
    expect((await tick(at("13T23:00:00"))).queuedFlushed).toBe(0);
    expect((await flush()).queuedFlushed).toBe(1);
    expect((await flush()).queuedFlushed).toBe(0);
    for (const change of [
      () => db.user.update({ where: { id: lp.userId }, data: { notificationPreference: "none" } }),
      () => db.globalSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", notificationOverride: "none" }, update: { notificationOverride: "none" } }),
      () => db.leaguePlayer.update({ where: { id: lp.id }, data: { isActive: false } }),
    ]) {
      const notification = await queue();
      await change();
      expect((await flush()).queuedFlushed).toBe(0);
      expect((await db.notification.findUniqueOrThrow({ where: { id: notification.id } })).smsStatus).toBeNull();
      await db.user.update({ where: { id: lp.userId }, data: { notificationPreference: null } });
      await db.globalSettings.updateMany({ data: { notificationOverride: "commissioner" } });
    }
    expect(fixture.sms).toHaveBeenCalledTimes(1);
  });
});
