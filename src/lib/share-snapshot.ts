import { pickLabels } from "./multi-select";

export const SHARE_TYPES = ["invitation", "league", "season", "game", "round"] as const;
export type ShareType = (typeof SHARE_TYPES)[number];

export function isShareType(value: unknown): value is ShareType {
  return typeof value === "string" && SHARE_TYPES.includes(value as ShareType);
}

export function isRoundRevealed(status: string): boolean {
  return status === "graded";
}

export interface ShareQuestionInput {
  category: string;
  questionText: string;
  answerFormat: string;
  optionA?: string | null;
  optionB?: string | null;
  optionC?: string | null;
  optionD?: string | null;
  correctOption?: string | null;
  correctAnswer?: string | null;
  orderingItems?: string | null;
  orderingCorrectOrder?: string | null;
  imageUrl?: string | null;
  imageAttribution?: string | null;
}

export function publicQuestion(
  status: string,
  question: ShareQuestionInput | null | undefined
): Record<string, unknown> | null {
  if (!question) return null;
  if (!isRoundRevealed(status)) {
    return { category: question.category, answerFormat: question.answerFormat };
  }

  let correctAnswer = question.correctAnswer ?? null;
  if (question.answerFormat === "multi_select" && question.correctOption)
    correctAnswer = pickLabels(question.orderingItems, question.correctOption);
  if (question.answerFormat === "multiple_choice" && question.correctOption) {
    const options: Record<string, string | null | undefined> = {
      A: question.optionA,
      B: question.optionB,
      C: question.optionC,
      D: question.optionD,
    };
    correctAnswer = options[question.correctOption] ?? question.correctOption;
  }

  return {
    category: question.category,
    questionText: question.questionText,
    answerFormat: question.answerFormat,
    correctAnswer,
    imageUrl: question.imageUrl ?? null,
    imageAttribution: question.imageAttribution ?? null,
  };
}

export interface StandingInput {
  leaguePlayerId: string;
  points: number;
  totalF1Points: number;
  bonusEarned: number;
  isEliminated?: boolean;
  leaguePlayer: {
    fakeNickname?: string | null;
    user: { nickname?: string | null; name?: string | null; avatarUrl?: string | null; image?: string | null };
  };
}

export function publicStandings(states: StandingInput[]) {
  return [...states]
    .sort((a, b) => b.points - a.points || b.bonusEarned - a.bonusEarned)
    .map((state) => ({
      leaguePlayerId: state.leaguePlayerId,
      nickname:
        state.leaguePlayer.fakeNickname ||
        state.leaguePlayer.user.nickname ||
        state.leaguePlayer.user.name ||
        "Player",
      avatarUrl: state.leaguePlayer.user.avatarUrl || state.leaguePlayer.user.image || null,
      points: state.points,
      seasonPoints: state.totalF1Points,
      isEliminated: Boolean(state.isEliminated),
    }));
}

export function aggregateSeasonStandings(games: Array<{ status: string; playerStates: StandingInput[] }>) {
  const totals = new Map<string, ReturnType<typeof publicStandings>[number]>();

  for (const game of games) {
    for (const standing of publicStandings(game.playerStates)) {
      const gamePoints = game.status === "completed" ? standing.seasonPoints : 0;
      const existing = totals.get(standing.leaguePlayerId);
      if (existing) {
        existing.seasonPoints += gamePoints;
        existing.points = standing.points;
        existing.isEliminated = standing.isEliminated;
      } else {
        totals.set(standing.leaguePlayerId, { ...standing, seasonPoints: gamePoints });
      }
    }
  }

  return [...totals.values()].sort(
    (a, b) => b.seasonPoints - a.seasonPoints || b.points - a.points || a.nickname.localeCompare(b.nickname)
  );
}
