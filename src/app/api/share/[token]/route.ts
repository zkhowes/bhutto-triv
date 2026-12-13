import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  aggregateSeasonStandings,
  publicQuestion,
  publicStandings,
} from "@/lib/share-snapshot";

const playerStateInclude = {
  leaguePlayer: {
    select: {
      fakeNickname: true,
      user: {
        select: { nickname: true, name: true, avatarUrl: true, image: true },
      },
    },
  },
} as const;

const roundInclude = {
  question: {
    select: {
      category: true,
      questionText: true,
      answerFormat: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      correctOption: true,
      correctAnswer: true,
      orderingItems: true,
      orderingCorrectOrder: true,
      imageUrl: true,
      imageAttribution: true,
    },
  },
  answers: {
    select: {
      isCorrect: true,
      pointsWon: true,
      placement: true,
      fastestLap: true,
      isAbsent: true,
      leaguePlayer: {
        select: {
          fakeNickname: true,
          user: { select: { nickname: true, name: true } },
        },
      },
    },
  },
} as const;

function publicRound(round: {
  id: string;
  number: number;
  status: string;
  isCancelled: boolean;
  question: Parameters<typeof publicQuestion>[1];
  answers: Array<{
    isCorrect: boolean | null;
    pointsWon: number;
    placement: number | null;
    fastestLap: boolean;
    isAbsent: boolean;
    leaguePlayer: {
      fakeNickname: string | null;
      user: { nickname: string | null; name: string | null };
    };
  }>;
}) {
  const revealed = round.status === "graded";
  return {
    id: round.id,
    number: round.number,
    status: round.isCancelled ? "cancelled" : round.status,
    question: publicQuestion(round.status, round.question),
    answers: revealed
      ? round.answers
          .map((answer) => ({
            nickname:
              answer.leaguePlayer.fakeNickname ||
              answer.leaguePlayer.user.nickname ||
              answer.leaguePlayer.user.name ||
              "Player",
            isCorrect: answer.isCorrect,
            pointsWon: answer.pointsWon,
            placement: answer.placement,
            fastestLap: answer.fastestLap,
            isAbsent: answer.isAbsent,
          }))
          .sort((a, b) => (a.placement ?? 999) - (b.placement ?? 999))
      : [],
  };
}

export async function GET(_req: NextRequest, props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const link = await prisma.shareableLink.findUnique({
    where: { token },
    include: {
      league: { select: { id: true, name: true, type: true, inviteCode: true } },
    },
  });

  if (!link || !link.isActive || (link.expiresAt && link.expiresAt <= new Date())) {
    return NextResponse.json({ error: "Link not found or expired" }, { status: 404 });
  }

  await prisma.shareableLink.update({
    where: { id: link.id },
    data: { viewCount: { increment: 1 } },
  });

  const league = { id: link.league.id, name: link.league.name, type: link.league.type };

  if (link.type === "invitation") {
    return NextResponse.json({
      type: link.type,
      league,
      invitation: { inviteCode: link.league.inviteCode },
    });
  }

  if (link.type === "round") {
    const round = link.entityId
      ? await prisma.round.findFirst({
          where: { id: link.entityId, game: { season: { leagueId: link.leagueId } } },
          include: {
            ...roundInclude,
            game: {
              include: {
                season: { select: { number: true } },
                playerStates: { include: playerStateInclude },
              },
            },
          },
        })
      : null;
    if (!round) return NextResponse.json({ error: "Shared round no longer exists" }, { status: 404 });

    return NextResponse.json({
      type: link.type,
      league,
      snapshot: {
        title: `Season ${round.game.season.number} · Game ${round.game.number} · Round ${round.number}`,
        subtitle: "Public round recap",
        status: round.status,
        hasCompletedGame: round.game.status === "completed",
        standings: publicStandings(round.game.playerStates),
        rounds: [publicRound(round)],
      },
    });
  }

  if (link.type === "game") {
    // Older game links stored a selected round as "gameId?round=roundId".
    // Keep those links alive while all new links store a clean entity ID.
    const gameId = link.entityId?.split("?")[0];
    const game = gameId
      ? await prisma.game.findFirst({
          where: { id: gameId, season: { leagueId: link.leagueId } },
          include: {
            season: { select: { number: true } },
            playerStates: { include: playerStateInclude },
            rounds: { orderBy: { number: "asc" }, include: roundInclude },
          },
        })
      : null;
    if (!game) return NextResponse.json({ error: "Shared game no longer exists" }, { status: 404 });

    return NextResponse.json({
      type: link.type,
      league,
      snapshot: {
        title: `Season ${game.season.number} · Game ${game.number}`,
        subtitle: "Public game scoreboard",
        status: game.status,
        hasCompletedGame: game.status === "completed",
        standings: publicStandings(game.playerStates),
        rounds: game.rounds.map(publicRound),
      },
    });
  }

  const season = link.type === "season" && link.entityId
    ? await prisma.season.findFirst({
        where: { id: link.entityId, leagueId: link.leagueId },
        include: {
          games: {
            orderBy: { number: "asc" },
            include: {
              playerStates: { include: playerStateInclude },
              rounds: { orderBy: { number: "asc" }, include: roundInclude },
            },
          },
        },
      })
    : await prisma.season.findFirst({
        where: { leagueId: link.leagueId },
        orderBy: { number: "desc" },
        include: {
          games: {
            orderBy: { number: "asc" },
            include: {
              playerStates: { include: playerStateInclude },
              rounds: { orderBy: { number: "asc" }, include: roundInclude },
            },
          },
        },
      });

  const latestGame = season?.games.at(-1) ?? null;
  return NextResponse.json({
    type: link.type,
    league,
    snapshot: {
      title: season ? `Season ${season.number}` : "League scoreboard",
      subtitle: link.type === "season" ? "Public season standings" : "Public league standings",
      status: season?.status ?? "pending",
      hasCompletedGame: season?.games.some((game) => game.status === "completed") ?? false,
      standings: season ? aggregateSeasonStandings(season.games) : [],
      rounds: latestGame?.rounds.map(publicRound) ?? [],
      latestGameNumber: latestGame?.number ?? null,
    },
  });
}
