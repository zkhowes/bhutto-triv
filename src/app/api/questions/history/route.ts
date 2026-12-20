import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { playedIn } from "@/lib/replay";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { searchParams } = new URL(req.url);
  const excludeLeagueId = searchParams.get("excludeLeagueId");

  // Find all graded rounds where this user was the at-bat player
  const rounds = await prisma.round.findMany({
    where: {
      status: "graded",
      atBatPlayerId: {
        not: null,
      },
      question: {
        creatorUserId: userId,
      },
      ...(excludeLeagueId
        ? { game: { season: { leagueId: { not: excludeLeagueId } } } }
        : {}),
    },
    include: {
      question: {
        select: {
          id: true,
          category: true,
          questionText: true,
          answerFormat: true,
          correctOption: true,
          correctAnswer: true,
          acceptableAnswers: true,
          optionA: true,
          optionB: true,
          optionC: true,
          optionD: true,
          correctAnswerUnit: true,
          orderingItems: true,
          orderingCorrectOrder: true,
          orderingDirection: true,
          orderingItemValues: true,
          imageUrl: true,
          imageSource: true,
          imageAttribution: true,
          originalQuestionId: true,
        },
      },
      answers: {
        include: {
          leaguePlayer: {
            include: {
              user: {
                select: {
                  nickname: true,
                  avatarUrl: true,
                  image: true,
                },
              },
            },
          },
        },
      },
      game: {
        select: {
          number: true,
          season: {
            select: {
              number: true,
              league: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  // Only report eligibility in leagues where this player is a member.
  const leagues = await prisma.league.findMany({
    where: { players: { some: { userId, isActive: true } } },
    select: { id: true, name: true },
  });
  const histories = await Promise.all(leagues.map(async league => ({
    league, used: await playedIn(prisma, league.id),
  })));

  const history = rounds.map((round) => {
    const nonAtBatAnswers = round.answers.filter(
      (a) => a.leaguePlayerId !== round.atBatPlayerId
    );
    const ratings = nonAtBatAnswers
      .map((a) => a.questionRating)
      .filter((r): r is number => r !== null);
    const avgRating = ratings.length > 0
      ? ratings.reduce((s, r) => s + r, 0) / ratings.length
      : null;
    const correctCount = nonAtBatAnswers.filter((a) => a.isCorrect && !a.isAbsent).length;
    const totalAnswered = nonAtBatAnswers.filter((a) => !a.isAbsent).length;
    const successRate = totalAnswered > 0 ? correctCount / totalAnswered : null;

    const q = round.question;
    const playedLeagues = q ? histories.filter(({ used }) =>
      used({ ...q, originalQuestionId: q.originalQuestionId || q.id })
    ).map(({ league }) => league) : [];

    return {
      roundId: round.id,
      roundNumber: round.number,
      gameNumber: round.game.number,
      seasonNumber: round.game.season.number,
      leagueName: round.game.season.league.name,
      leagueId: round.game.season.league.id,
      question: round.question,
      questionId: round.question?.id ?? null,
      avgRating,
      successRate,
      createdAt: round.createdAt,
      playedLeagues,
      playedLeagueIds: playedLeagues.map((l) => l.id),
      playerResults: nonAtBatAnswers.map((a) => ({
        name: a.leaguePlayer.fakeNickname || a.leaguePlayer.user.nickname,
        avatarUrl: a.leaguePlayer.user.avatarUrl || a.leaguePlayer.user.image,
        isCorrect: a.isCorrect,
        isAbsent: a.isAbsent,
        pointsWon: a.pointsWon,
        selectedOption: a.selectedOption,
        freeTextAnswer: a.freeTextAnswer,
        betAmount: a.betAmount,
        placement: a.placement,
        fastestLap: a.fastestLap,
        gradedBy: a.gradedBy,
        powerUpType: a.powerUpType,
        powerUpCost: a.powerUpCost,
        cheatSeekerData: a.cheatSeekerData,
        questionRating: a.questionRating,
      })),
    };
  });

  return NextResponse.json({ history });
}
