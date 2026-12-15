import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { initializeSeason, submitQuestion, placeBet, submitAnswer } from "../src/lib/game-engine";

export { expect, prisma };

export interface Player { userId: string; leaguePlayerId: string; nickname: string }
export interface Seeded {
  leagueId: string;
  gameId: string;
  roundId: string;
  /** Batting order for round 1: author first. */
  author: Player;
  others: Player[];
  commissioner: Player;
}

const NAMES = ["Tashi", "Pema", "Karma", "Dorji", "Sonam"];

/** A fresh league with a started season. Round 1 is awaiting the author's question. */
export async function seedLeague(players = 3, opts: { autoSkip?: boolean; gamesPerSeason?: number } = {}): Promise<Seeded> {
  const tag = randomUUID().slice(0, 6);
  const users = await Promise.all(NAMES.slice(0, players).map((name, i) =>
    prisma.user.create({
      data: {
        nickname: `${name}`, name: `${name} ${tag}`, email: `${name.toLowerCase()}-${tag}@e2e.local`,
        profileComplete: true, notificationPreference: "none", timezone: "UTC",
        lastSeenWhatsNew: new Date("2100-01-01"),
      },
    })));
  const league = await prisma.league.create({
    data: {
      name: `Peak Testers ${tag}`, inviteCode: tag, quietHoursEnabled: false,
      autoSkipEnabled: opts.autoSkip ?? false,
      gamesPerSeason: opts.gamesPerSeason ?? 10,
      players: { create: users.map((u, i) => ({ userId: u.id, role: i === 0 ? "commissioner" : "player" })) },
    },
    include: { players: true },
  });
  const seasonId = await initializeSeason(league.id);
  const round = await prisma.round.findFirstOrThrow({ where: { game: { seasonId }, number: 1 } });
  const toPlayer = (lp: { id: string; userId: string }): Player => ({
    userId: lp.userId, leaguePlayerId: lp.id,
    nickname: users.find(u => u.id === lp.userId)!.nickname!,
  });
  const author = toPlayer(league.players.find(p => p.id === round.atBatPlayerId)!);
  const others = league.players.filter(p => p.id !== round.atBatPlayerId).map(toPlayer);
  const commissioner = toPlayer(league.players.find(p => p.role === "commissioner")!);
  return { leagueId: league.id, gameId: round.gameId, roundId: round.id, author, others, commissioner };
}

export const MC_QUESTION = {
  category: "Geography",
  questionText: "Which country is home to Jomolhari, the sacred peak on the Tibet border?",
  answerFormat: "multiple_choice",
  optionA: "Nepal", optionB: "Bhutan", optionC: "India", optionD: "Pakistan",
  correctOption: "B",
};

export async function authorSubmits(s: Seeded, q: Record<string, unknown> = MC_QUESTION) {
  await submitQuestion(s.roundId, { ...(q as typeof MC_QUESTION), leaguePlayerId: s.author.leaguePlayerId, creatorUserId: s.author.userId });
}

export async function betAndAnswer(s: Seeded, p: Player, bet: number, option: string) {
  await placeBet(s.roundId, p.leaguePlayerId, p.userId, bet);
  await submitAnswer(s.roundId, p.leaguePlayerId, { selectedOption: option, questionRating: 4 });
}

export async function signIn(context: BrowserContext, p: Player) {
  const token = await encode({
    token: { id: p.userId, sub: p.userId, name: p.nickname, profileComplete: true, nickname: p.nickname, isSuperAdmin: false },
    secret: process.env.NEXTAUTH_SECRET || "e2e-only-secret",
  });
  await context.addCookies([{
    name: "__Secure-next-auth.session-token", value: token, domain: "localhost", path: "/",
    httpOnly: true, secure: true, sameSite: "None",
  }]);
}

/** A signed-in page for a player, in its own context with the project's device. */
export async function playerPage(browser: Browser, p: Player): Promise<Page> {
  const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor } = test.info().project.use;
  const context = await browser.newContext({ viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL: "http://localhost:3100" });
  await signIn(context, p);
  return context.newPage();
}

export const test = base;

/** Play round `n` to completion through the engine: its author asks the MC
 *  question and every other player wagers 2 and answers (first correct). */
export async function playRound(s: Seeded, n: number) {
  const round = await prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, number: n } });
  const everyone = [s.author, ...s.others];
  const author = everyone.find(p => p.leaguePlayerId === round.atBatPlayerId)!;
  await submitQuestion(round.id, { ...MC_QUESTION, questionText: `${MC_QUESTION.questionText} (round ${n})`, leaguePlayerId: author.leaguePlayerId, creatorUserId: author.userId });
  const answerers = everyone.filter(p => p !== author);
  for (const [i, p] of answerers.entries()) {
    await placeBet(round.id, p.leaguePlayerId, p.userId, 2);
    await submitAnswer(round.id, p.leaguePlayerId, { selectedOption: i === 0 ? "B" : "A", questionRating: 4 });
  }
  return { roundId: round.id, author };
}

/** The player who is at bat for round `n`. */
export async function authorOf(s: Seeded, n: number): Promise<Player> {
  const round = await prisma.round.findFirstOrThrow({ where: { gameId: s.gameId, number: n } });
  return [s.author, ...s.others].find(p => p.leaguePlayerId === round.atBatPlayerId)!;
}

/** Play every round of the current game to completion through the engine. */
export async function playGame(s: Seeded) {
  const rounds = await prisma.round.count({ where: { gameId: s.gameId } });
  let last: Awaited<ReturnType<typeof playRound>> | null = null;
  for (let n = 1; n <= rounds; n++) last = await playRound(s, n);
  return last!;
}
