import { resolveTestPlayer } from "./test-mode";
import { flagWindowClosers } from "./flag-window";
import { backfillRoundFact } from "./round-fact";
import { prisma } from "@/lib/prisma";
import { DEFAULT_QUIET_HOURS_TZ } from "@/lib/quiet-hours";

export interface RoundViewer { userId: string; isSuperAdmin?: boolean; actAsPlayerId?: string | null }
export type RoundPayloadResult = { status: number; body: Record<string, unknown> };

interface AuthorStats { avgRating: number | null; ratingCount: number; successRate: number | null }
const statsCache = new Map<string, { at: number; value: AuthorStats }>();
const STATS_TTL_MS = 5 * 60_000;

/** The question author's track record across leagues, shown while players wager.
 *  It changes only when a round closes, so a short per-instance cache is safe. */
async function authorStats(atBatPlayerId: string, loadedUserId?: string): Promise<AuthorStats | null> {
  const hit = statsCache.get(atBatPlayerId);
  if (hit && Date.now() - hit.at < STATS_TTL_MS) return hit.value;
  // The roster already includes the author in normal games. Historical rounds
  // can reference a player outside that roster, so keep the lookup as a fallback.
  const userId = loadedUserId ?? (await prisma.leaguePlayer.findUnique({
    where: { id: atBatPlayerId }, select: { userId: true },
  }))?.userId;
  if (!userId) return null;
  const playerIds = (await prisma.leaguePlayer.findMany({ where: { userId }, select: { id: true } })).map(p => p.id);
  const answered = { round: { status: "graded", atBatPlayerId: { in: playerIds } }, leaguePlayerId: { notIn: playerIds }, isAbsent: false };
  const [ratingAgg, graded, correct] = await Promise.all([
    prisma.round.aggregate({
      where: { status: "graded", questionComposite: { not: null }, atBatPlayerId: { in: playerIds } },
      _avg: { questionComposite: true },
      _count: { questionComposite: true },
    }),
    prisma.roundAnswer.count({ where: { ...answered, isCorrect: { not: null } } }),
    prisma.roundAnswer.count({ where: { ...answered, isCorrect: true } }),
  ]);
  const value: AuthorStats = {
    ratingCount: ratingAgg._count.questionComposite,
    avgRating: ratingAgg._count.questionComposite >= 1 ? ratingAgg._avg.questionComposite : null,
    successRate: graded > 0 ? correct / graded : null,
  };
  statsCache.set(atBatPlayerId, { at: Date.now(), value });
  return value;
}

/** The round as one viewer may see it: unanswered questions stay hidden until
 *  the viewer wagers, and other players' answers stay hidden until grading. */
export async function buildRoundPayload(roundId: string, viewer: RoundViewer): Promise<RoundPayloadResult> {
  const actAsPlayerId = viewer.actAsPlayerId ?? null;
  const round = await prisma.round.findUnique({
    where: { id: roundId },
    include: {
      question: true,
      answers: {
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
      game: {
        include: {
          season: {
            include: {
              league: {
                select: {
                  id: true,
                  name: true,
                  type: true,
                  dailyDeadline: true,
                  deadlineTimezone: true,
                  answerTimerSeconds: true,
                  autoSkipEnabled: true,
                  quietHoursEnabled: true,
                  quietHoursStart: true,
                  quietHoursEnd: true,
                },
              },
            },
          },
          playerStates: {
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
        },
      },
    },
  });

  if (!round) {
    return { status: 404, body: { error: "Round not found" } };
  }

  // Require league membership to view round data. Everything below that only
  // depends on the round is fetched in parallel with the membership check.
  const leagueId = round.game.season.league.id;
  const isBettingPhase = round.status === "question_submitted" || round.status === "category_revealed";
  const [membership, flagReview, laterGradedRound, commissioner, atBatStats, backings] = await Promise.all([
    prisma.leaguePlayer.findFirst({
      where: { leagueId, userId: viewer.userId, isActive: true },
      select: { id: true },
    }),
    prisma.flagReview.findUnique({
      where: { roundId: round.id },
      select: { id: true, status: true, flaggedById: true, objection: true },
    }),
    // A later graded round, or a later game having started, closes the flag window.
    prisma.round.findFirst({ where: flagWindowClosers(round, leagueId), select: { id: true } }),
    prisma.leaguePlayer.findFirst({
      where: { leagueId, role: "commissioner", isActive: true },
      select: { user: { select: { timezone: true } } },
    }),
    isBettingPhase && round.atBatPlayerId ? authorStats(
      round.atBatPlayerId,
      round.game.playerStates.find(ps => ps.leaguePlayerId === round.atBatPlayerId)?.leaguePlayer.userId,
    ) : null,
    isBettingPhase ? prisma.roundAnswer.findMany({
      where: { backedGameId: round.gameId }, select: { leaguePlayerId: true },
    }) : [],
  ]);
  if (!membership && !viewer.isSuperAdmin) {
    return { status: 403, body: { error: "Not a member of this league" } };
  }
  if (actAsPlayerId && actAsPlayerId !== membership?.id &&
      !(await resolveTestPlayer(actAsPlayerId, viewer.userId, viewer.isSuperAdmin))) {
    return { status: 403, body: { error: "Cannot view another player's answers" } };
  }
  backfillRoundFact(round);


  // If round is not yet graded, hide some answer details for non-graded rounds
  const isGraded = round.status === "graded" || round.status === "under_review";
  const userId = viewer.userId;

  const processedAnswers = round.answers.map((answer) => {
    const isMyAnswer = actAsPlayerId
      ? answer.leaguePlayerId === actAsPlayerId
      : answer.userId === userId;

    // After grading, show everything
    if (isGraded) {
      return {
        ...answer,
        question: undefined,
      };
    }

    // Before grading:
    // - Show own answers fully
    // - Show others' bet amounts and status (bet placed, answered, etc.)
    // - Don't reveal correctness or specific answers
    if (isMyAnswer) {
      return answer;
    }

    return {
      id: answer.id,
      roundId: answer.roundId,
      leaguePlayerId: answer.leaguePlayerId,
      userId: answer.userId,
      betAmount: answer.betAmount,
      betPlacedAt: answer.betPlacedAt,
      answeredAt: answer.answeredAt,
      isAbsent: answer.isAbsent,
      isBlindBet: answer.isBlindBet,
      // Hide these until graded
      selectedOption: null,
      freeTextAnswer: null,
      isCorrect: null,
      gradedBy: null,
      pointsWon: 0,
      f1Points: 0,
      placement: null,
      fastestLap: false,
      powerUpType: null,
      powerUpCost: 0,
      powerUpData: null,
      cheatSeekerData: null,
      questionRating: null,
      leaguePlayer: answer.leaguePlayer,
    };
  });

  // Hide question text until player has bet (for non-graded rounds)
  let questionData = round.question;
  if (questionData && !isGraded && userId) {
    const myAnswer = actAsPlayerId
      ? round.answers.find((a) => a.leaguePlayerId === actAsPlayerId)
      : round.answers.find((a) => a.userId === userId);
    // Busted players bypass the bet gate once the category is revealed —
    // they're on the answer-only path, so they need to see the question.
    const myLeaguePlayerId = actAsPlayerId
      ?? round.game.playerStates.find((ps) => ps.leaguePlayer.user.id === userId)?.leaguePlayerId
      ?? null;
    const myPlayerState = myLeaguePlayerId
      ? round.game.playerStates.find((ps) => ps.leaguePlayerId === myLeaguePlayerId)
      : null;
    // Busted players bypass the bet gate as soon as a question exists — no
    // bet to place, so the bet-screen placeholder would just block them from
    // answering. question_submitted and category_revealed both qualify.
    const isBustedAnswerPhase =
      !!myPlayerState?.isEliminated &&
      (round.status === "question_submitted" || round.status === "category_revealed");
    if (isBustedAnswerPhase && !questionData.exposed && myLeaguePlayerId !== round.atBatPlayerId) {
      // Players at zero see the prompt without creating a wager record.
      await prisma.question.updateMany({ where: { id: questionData.id, exposed: false }, data: { exposed: true } });
    }
    if (!myAnswer?.betPlacedAt && !isBustedAnswerPhase) {
      // Player hasn't bet yet, only show category + answerFormat (safe to reveal format)
      questionData = {
        ...questionData,
        questionText: "[Place your bet to see the question]",
        optionA: null,
        optionB: null,
        optionC: null,
        optionD: null,
        correctOption: null,
        correctAnswer: null,
        acceptableAnswers: null,
        imageUrl: null,
        imageSource: null,
        imageAttribution: null,
        orderingItems: null,
        orderingCorrectOrder: null,
        orderingDirection: null,
        orderingItemValues: null,
      };
    } else {
      // Player has bet, show question but hide correct answer/order
      questionData = {
        ...questionData,
        correctOption: null,
        correctAnswer: null,
        acceptableAnswers: null,
        orderingCorrectOrder: null,
        orderingItemValues: null,
      };
    }
  }

  const atBatAvgRating = atBatStats?.avgRating ?? null;
  const atBatRatingCount = atBatStats?.ratingCount ?? 0;
  const atBatSuccessRate = atBatStats?.successRate ?? null;

  // Compute question quality score for graded rounds
  let questionScore: { avgRating: number | null; successRate: number | null; composite: number | null } | null = null;
  if (round.status === "graded" || round.status === "under_review") {
    const { computeQuestionComposite } = await import("@/lib/scoring");
    const nonAtBatAnswers = round.answers.filter(
      (a) => a.leaguePlayerId !== round.atBatPlayerId && !a.isAbsent
    );
    const ratings = nonAtBatAnswers
      .map((a) => a.questionRating)
      .filter((r): r is number => r !== null);
    const avgRating = ratings.length > 0
      ? ratings.reduce((s, r) => s + r, 0) / ratings.length
      : null;
    const correctCount = nonAtBatAnswers.filter((a) => a.isCorrect).length;
    const successRate = nonAtBatAnswers.length > 0
      ? correctCount / nonAtBatAnswers.length
      : null;
    const composite = computeQuestionComposite(
      avgRating,
      round.question?.answerFormat || "free_text",
      nonAtBatAnswers.map((a) => ({
        isCorrect: a.isCorrect,
        freeTextAnswer: a.freeTextAnswer,
      })),
      round.question?.correctAnswer || null
    );
    questionScore = { avgRating, successRate, composite };
  }

  // Check if current player's flag is used (for showing/hiding flag button)
  const currentPlayerId = actAsPlayerId || round.game.playerStates.find(
    (ps) => ps.leaguePlayer.user.id === userId
  )?.leaguePlayerId;
  const currentPlayerState = currentPlayerId
    ? round.game.playerStates.find((ps) => ps.leaguePlayerId === currentPlayerId)
    : null;

  // Pending reviewer proposal: contains the PROPOSED answer key, so only the
  // question's creator should ever see it. Strip for everyone else. Also strip
  // once the round leaves the decision-eligible window (graded / cancelled).
  let questionWithReview = questionData;
  if (questionWithReview && "pendingReviewProposal" in questionWithReview) {
    const isCreator = round.question?.creatorUserId === userId;
    const eligibleStatus =
      round.status === "question_submitted" || round.status === "category_revealed";
    if (!isCreator || !eligibleStatus) {
      questionWithReview = {
        ...questionWithReview,
        pendingReviewProposal: null,
        pendingReviewNotes: null,
        pendingReviewConfidence: null,
        pendingReviewLogId: null,
      };
    }
  }

  // Resolve commissioner timezone for client-side quiet-hours math
  const league = round.game.season.league;
  const quietHours = {
    enabled: league.quietHoursEnabled,
    start: league.quietHoursStart,
    end: league.quietHoursEnd,
    timezone: commissioner?.user?.timezone ?? DEFAULT_QUIET_HOURS_TZ,
  };

  return { status: 200, body: {
    ...round,
    question: questionWithReview ? {
      ...questionWithReview, exposed: undefined, submissionKey: undefined, reservedPrompt: undefined, reservedRoot: undefined,
    } : null,
    answers: processedAnswers,
    friendOptions: isBettingPhase && !backings.some(b => b.leaguePlayerId === currentPlayerId)
      ? round.game.playerStates.filter(ps =>
          ps.leaguePlayerId !== round.atBatPlayerId && ps.leaguePlayerId !== currentPlayerId &&
          ps.leaguePlayer.isActive && !ps.leaguePlayer.isPaused && !ps.isEliminated && ps.points > 0
        ).map(ps => ps.leaguePlayerId)
      : [],
    atBatAvgRating,
    atBatRatingCount,
    atBatSuccessRate,
    questionScore,
    flagReview: flagReview || null,
    flagUsed: currentPlayerState?.flagUsed ?? false,
    flagWindowOpen: !laterGradedRound,
    activePlayerCount: round.game.playerStates.filter((ps) => !ps.leaguePlayer.isPaused).length,
    quietHours,
  } };
}
