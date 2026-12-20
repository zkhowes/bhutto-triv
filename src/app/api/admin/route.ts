import { activity, operations, realGame, realLeague, realRound, realUser } from "@/lib/admin-metrics";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audited, requireSuperAdmin } from "@/lib/admin-auth";

// GET - Super admin dashboard data
export async function GET(req: NextRequest) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const tests = req.nextUrl.searchParams.get("tests") === "1";
  const user = tests ? {} : realUser;
  const league = tests ? {} : realLeague;
  const game = tests ? {} : realGame;
  const round = tests ? {} : realRound;
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalPlayers,
    totalLeagues,
    activeLeagues,
    totalGamesStarted,
    totalGamesCompleted,
    totalQuestions,
    totalRounds,
    activeUsers7d,
    activeUsers30d,
    allLeagues,
    commissioners, participants7d, participants30d, summary,
  ] = await Promise.all([
    prisma.user.count({ where: user }),
    prisma.league.count({ where: league }),
    prisma.league.count({ where: { ...league, isActive: true } }),
    prisma.game.count({ where: { ...game, status: { not: "pending" } } }),
    prisma.game.count({ where: { ...game, status: "completed" } }),
    prisma.question.count({ where: { round } }),
    prisma.round.count({ where: { ...round, status: { not: "pending" } } }),
    prisma.user.count({ where: { ...user, lastLoginAt: { gte: sevenDaysAgo } } }),
    prisma.user.count({ where: { ...user, lastLoginAt: { gte: thirtyDaysAgo } } }),
    prisma.league.findMany({
      where: league,
      orderBy: { createdAt: "desc" },
      include: {
        players: {
          where: { role: "commissioner" },
          include: {
            user: { select: { nickname: true, email: true } },
          },
        },
        _count: { select: { players: true } },
        seasons: {
          orderBy: { number: "desc" },
          take: 1,
          include: {
            games: { orderBy: { number: "desc" }, take: 1,
              include: { rounds: { where: { status: { in: ["awaiting_question", "question_submitted", "category_revealed", "under_review"] } },
                select: { status: true, pausedAt: true }, take: 1 } } },
          },
        },
      },
    }),
    // Get all commissioners
    prisma.leaguePlayer.findMany({
      where: { role: "commissioner", league },
      include: {
        user: {
          select: {
            id: true,
            nickname: true,
            email: true,
            createdAt: true,
          },
        },
        league: {
          select: {
            id: true,
            name: true,
            _count: { select: { players: true } },
          },
        },
      },
    }),
    activity(7, tests), activity(30, tests), operations(tests, req.nextUrl.searchParams.get("league") || undefined),
  ]);

  // Calculate average league size
  const activeLeaguesForSize = allLeagues.filter((l) => l.isActive);
  const avgLeagueSize =
    activeLeaguesForSize.length > 0
      ? activeLeaguesForSize.reduce((sum, l) => sum + l._count.players, 0) /
        activeLeaguesForSize.length
      : 0;

  // Group commissioners by user
  const commissionersByUser = new Map<
    string,
    { user: any; leagues: any[] }
  >();
  commissioners.forEach((c) => {
    if (!commissionersByUser.has(c.userId)) {
      commissionersByUser.set(c.userId, {
        user: c.user,
        leagues: [],
      });
    }
    commissionersByUser.get(c.userId)!.leagues.push(c.league);
  });

  return NextResponse.json({
    summary, refreshed: now,
    overview: {
      participants7d, participants30d,
      totalPlayers,
      totalLeagues,
      activeLeagues,
      totalGamesStarted,
      totalGamesCompleted,
      totalQuestions,
      totalRounds,
      activeUsers7d,
      activeUsers30d,
      avgLeagueSize: Math.round(avgLeagueSize * 10) / 10,
      gameCompletionRate:
        totalGamesStarted > 0
          ? Math.round((totalGamesCompleted / totalGamesStarted) * 100)
          : 0,
    },
    leagues: allLeagues.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      commissioner:
        l.players[0]?.user?.nickname || l.players[0]?.user?.email || "Unknown",
      commissionerUserId: l.players[0]?.userId ?? null,
      playerCount: l._count.players,
      currentSeason: l.seasons[0]?.number || 0,
      currentSeasonId: l.seasons[0]?.id ?? null,
      currentGame: l.seasons[0]?.games[0]?.number || 0,
      openRound: l.seasons[0]?.games[0]?.rounds[0] ?? null,
      currentGameId: l.seasons[0]?.games[0]?.id ?? null,
      createdAt: l.createdAt,
      isActive: l.isActive,
      notificationMode: l.notificationMode,
    })),
    commissioners: Array.from(commissionersByUser.values()).map((c) => ({
      id: c.user.id,
      nickname: c.user.nickname,
      email: c.user.email,
      leagueCount: c.leagues.length,
      leagues: c.leagues.map((l: any) => ({ id: l.id, name: l.name })),
      totalPlayers: c.leagues.reduce(
        (sum: number, l: any) => sum + l._count.players,
        0
      ),
      createdAt: c.user.createdAt,
    })),
  });
}

// POST - Admin actions
export async function POST(req: NextRequest) {
  const { session, error } = await requireSuperAdmin();
  if (error) return error;

  const { action, entityId, reason } = await req.json();

  if (!["deactivate_league", "deactivate_user"].includes(action) || typeof entityId !== "string") {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  return audited(session.user.id, action, action === "deactivate_user" ? "user" : "league", entityId, async () => {
    switch (action) {
      case "deactivate_league":
        await prisma.league.update({
          where: { id: entityId },
          data: {
            isActive: false,
            deactivatedAt: new Date(),
            deactivateReason: reason,
          },
        });
        return NextResponse.json({ success: true });

      case "deactivate_user":
        // Soft deactivate by removing from all leagues
        await prisma.leaguePlayer.updateMany({
          where: { userId: entityId },
          data: { isActive: false },
        });
        return NextResponse.json({ success: true });

      default:
        return NextResponse.json(
          { error: "Unknown action" },
          { status: 400 }
        );
    }
  });
}
