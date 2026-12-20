import { prisma } from "./prisma";

export const realLeague = { type: { not: "test" } };
export const realGame = { season: { league: realLeague } };
export const realRound = { game: realGame };
export const realUser = { leaguePlayers: { none: { isFake: true } } };

export async function activity(days: number, includeTests: boolean) {
  const since = new Date(Date.now() - days * 86400000);
  const round = includeTests ? {} : realRound;
  const [writers, players] = await Promise.all([
    prisma.question.findMany({ where: { round, createdAt: { gte: since } }, select: { creatorUserId: true }, distinct: ["creatorUserId"] }),
    prisma.roundAnswer.findMany({ where: { round, OR: [{ betPlacedAt: { gte: since } }, { answeredAt: { gte: since } }] },
      select: { userId: true }, distinct: ["userId"] }),
  ]);
  return new Set([...writers.map(q => q.creatorUserId), ...players.map(a => a.userId)]).size;
}

export async function operations(includeTests: boolean, leagueId?: string) {
  const since = new Date(Date.now() - 30 * 86400000);
  const league = { ...(includeTests ? {} : realLeague), id: leagueId };
  const game = { season: { league } };
  const [open, checks, leagues, games, graded] = await Promise.all([
    prisma.round.findMany({ where: { game, status: { in: ["awaiting_question", "question_submitted", "category_revealed", "under_review"] },
      pausedAt: null, isCancelled: false }, select: { updatedAt: true, status: true } }),
    prisma.questionReviewLog.findMany({ where: { question: { round: { game } }, createdAt: { gte: since } },
      select: { format: true, status: true, modelUsed: true, proposedChange: true, questionId: true,
        question: { select: { reviewDecision: true, round: { select: { flagReview: { select: { status: true } } } } } } } }),
    prisma.league.findMany({ where: league, select: { id: true } }),
    prisma.game.count({ where: { ...game, startedAt: { gte: since } } }),
    prisma.league.count({ where: { ...league, seasons: { some: { games: { some: { rounds: { some: { status: "graded", updatedAt: { gte: since } } } } } } } } }),
  ]);
  const [events, completed] = await Promise.all([
    prisma.replayEvent.groupBy({ by: ["kind", "format"], where: { createdAt: { gte: since }, leagueId: { in: leagues.map(l => l.id) } }, _count: true }),
    prisma.game.count({ where: { ...game, startedAt: { gte: since }, status: "completed" } }),
  ]);
  const lines = [`${graded} leagues with graded rounds · ${completed}/${games} games started in this period completed`];
  const threshold = Number(process.env.ADMIN_STALL_HOURS || 24);
  for (const phase of new Set(open.map(r => r.status))) {
    const times = open.filter(r => r.status === phase).map(r => (Date.now() - r.updatedAt.getTime()) / 3600000).sort((a,b) => a-b);
    const percentile = (p: number) => times[Math.ceil(p * times.length)-1].toFixed(1);
    lines.push(`${phase.replaceAll("_"," ")} · ${times.length} open · hours since update (median ${percentile(.5)}, p95 ${percentile(.95)}) · ${times.filter(t => t > threshold).length} over ${threshold}h`);
  }
  for (const format of new Set(checks.map(r => r.format))) {
    const logs = checks.filter(r => r.format === format);
    const reviews = logs.filter(r => r.modelUsed !== "commissioner-regrade");
    const decisions = reviews.filter(r => r.question.reviewDecision);
    const accepted = decisions.filter(r => r.question.reviewDecision === "accepted").length;
    const flags = new Set(reviews.filter(r => r.question.round?.flagReview?.status === "agreed").map(r => r.questionId));
    lines.push(`${format.replaceAll("_"," ")} · ${reviews.length} checks · ${reviews.filter(r => r.proposedChange).length} proposals · ${accepted} accepted · ${decisions.length - accepted} declined · ${reviews.filter(r => r.status !== "ok").length} unavailable or failed · ${flags.size} upheld flags · ${logs.length-reviews.length} regrades`);
  }
  for (const e of events) lines.push(`Replay · ${e.format.replaceAll("_"," ")} · ${e.kind} ${e._count}`);
  return lines;
}
