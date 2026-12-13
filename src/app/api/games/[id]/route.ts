import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_QUIET_HOURS_TZ } from "@/lib/quiet-hours";
import { buildRoundPayload } from "@/lib/round-payload";

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);

  const game = await prisma.game.findUnique({
    where: { id: params.id },
    include: {
      season: {
        include: {
          league: {
            select: {
              id: true,
              name: true,
              type: true,
              answerTimerSeconds: true,
              autoSkipEnabled: true,
              quietHoursEnabled: true,
              quietHoursStart: true,
              quietHoursEnd: true,
            },
          },
        },
      },
      rounds: {
        orderBy: { number: "asc" },
        include: {
          question: {
            select: { id: true, category: true, answerFormat: true },
          },
        },
      },
      battingOrder: {
        orderBy: { position: "asc" },
        include: {
          leaguePlayer: {
            include: {
              user: {
                select: {
                  id: true,
                  nickname: true,
                  avatarUrl: true,
                  image: true,
                },
              },
            },
          },
        },
      },
      playerStates: {
        orderBy: { totalF1Points: "desc" },
        include: {
          leaguePlayer: {
            include: {
              user: {
                select: {
                  id: true,
                  nickname: true,
                  avatarUrl: true,
                  image: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  // Role, previous-game recap and commissioner timezone are independent reads.
  const leagueId = game.season.league.id;
  const [leaguePlayer, prevGame, commissioner] = await Promise.all([
    session?.user?.id
      ? prisma.leaguePlayer.findFirst({
          where: { leagueId, userId: session.user.id, isActive: true },
          select: { id: true, role: true },
        })
      : Promise.resolve(null),
    game.number > 1
      ? prisma.game.findFirst({
          where: { seasonId: game.seasonId, number: game.number - 1 },
          select: {
            rounds: {
              where: { status: "graded", isCancelled: false },
              orderBy: { number: "desc" },
              take: 1,
              select: { id: true },
            },
          },
        })
      : Promise.resolve(null),
    prisma.leaguePlayer.findFirst({
      where: { leagueId, role: "commissioner", isActive: true },
      select: { user: { select: { timezone: true } } },
    }),
  ]);
  const myRole: string | null = leaguePlayer?.role ?? null;
  const myPlayerId: string | null = leaguePlayer?.id ?? null;

  // Require league membership to view game data
  if (!myPlayerId && !session?.user?.isSuperAdmin) {
    return NextResponse.json({ error: "Not a member of this league" }, { status: 403 });
  }
  const previousGameLastRoundId: string | null = prevGame?.rounds[0]?.id ?? null;

  // Check if current user can late-join this game
  let canJoinLate = false;
  if (myPlayerId && game.status === "active") {
    const isInGame = game.playerStates.some((ps) => ps.leaguePlayerId === myPlayerId);
    if (!isInGame) {
      const hasGradedRound = game.rounds.some((r) => r.status === "graded");
      canJoinLate = !hasGradedRound;
    }
  }

  const quietHours = {
    enabled: game.season.league.quietHoursEnabled,
    start: game.season.league.quietHoursStart,
    end: game.season.league.quietHoursEnd,
    timezone: commissioner?.user?.timezone ?? DEFAULT_QUIET_HOURS_TZ,
  };

  // Include the current round so the game screen opens with one request.
  const playable = game.rounds.filter((r) => !r.isCancelled);
  const active = playable.find((r) => r.status !== "pending" && r.status !== "graded") ?? playable[playable.length - 1];
  const actAs = new URL(_req.url).searchParams.get("actAs");
  const activeRound = active && session?.user?.id
    ? await buildRoundPayload(active.id, { userId: session.user.id, isSuperAdmin: session.user.isSuperAdmin, actAsPlayerId: actAs })
    : null;

  return NextResponse.json({
    ...game,
    activeRound: activeRound?.status === 200 ? activeRound.body : null,
    myRole,
    myPlayerId,
    canJoinLate,
    previousGameLastRoundId,
    quietHours,
  });
}
