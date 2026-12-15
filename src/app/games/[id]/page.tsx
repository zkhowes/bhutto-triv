"use client";

import { useSession } from "next-auth/react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { useState, useEffect, useCallback, useRef } from "react";
import NavBar from "@/components/layout/NavBar";
import Link from "next/link";
import Avatar from "@/components/ui/Avatar";
import dynamic from "next/dynamic";
import ShareButton from "@/components/ui/ShareButton";
import ScoreBalance from "@/components/game/ScoreBalance";
import { FormatTag } from "@/components/brand/FormatGlyph";
import styles from "./scorecard.module.css";
import StandingsCard, { type StandingRow } from "./StandingsCard";
import GuideControl from "@/components/game/GuideControl";
import RoundControl from "@/components/game/RoundControl";
import { nextFactCheck } from "@/lib/recap-fact-refresh";
import BoxScoreControl from "@/components/game/BoxScoreControl";
import { STARTING_POINTS } from "@/lib/constants";
import { useRequireProfile } from "@/hooks/useRequireProfile";
import { CHART_COLORS } from "@/components/game/GameChart";
import AutoSkipAnnouncementModal from "@/components/ui/AutoSkipAnnouncementModal";

const GameChart = dynamic(() => import("@/components/game/GameChart"), {
  ssr: false,
});

interface GameData {
  id: string;
  number: number;
  status: string;
  totalRounds: number;
  myRole: string | null;
  myPlayerId: string | null;
  canJoinLate: boolean;
  previousGameLastRoundId: string | null;
  season: {
    id: string;
    number: number;
    league: {
      id: string;
      name: string;
      type: string;
      answerTimerSeconds: number;
      autoSkipEnabled: boolean;
    };
  };
  quietHours?: { enabled: boolean; start: number; end: number; timezone: string };
  seasonSummary?: {
    number: number;
    status: string;
    gamesPerSeason: number;
    gamesCompleted: number;
    standings: Array<{ leaguePlayerId: string; name: string; avatar: string | null; seasonPoints: number }>;
  };
  previousGame?: {
    id: string;
    number: number;
    playerStates: Array<{ leaguePlayerId: string; points: number; bonusEarned: number; totalF1Points: number; isEliminated: boolean }>;
  } | null;
  nextGame?: { id: string; number: number; seasonNumber: number } | null;
  rounds: Array<{
    id: string;
    number: number;
    status: string;
    isCancelled: boolean;
    atBatPlayerId: string | null;
    onDeckPlayerId: string | null;
    inTheHolePlayerId: string | null;
    question: { id: string; category: string; answerFormat: string } | null;
  }>;
  battingOrder: Array<{
    position: number;
    leaguePlayer: {
      id: string;
      fakeNickname: string | null;
      user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
    };
  }>;
  playerStates: Array<{
    leaguePlayerId: string;
    points: number;
    startingPoints: number;
    bonusEarned: number;
    totalF1Points: number;
    isEliminated: boolean;
    blindBetUsed: boolean;
    leaguePlayer: {
      id: string;
      isFake?: boolean;
      fakeNickname: string | null;
      user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
    };
  }>;
}

interface RoundData {
  id: string;
  number: number;
  status: string;
  updatedAt: string;
  funFact: string | null;
  funFactSourceUrl?: string | null;
  funFactCorroborationUrl?: string | null;
  categoryRevealAt: string | null;
  atBatPlayerId: string | null;
  onDeckPlayerId: string | null;
  inTheHolePlayerId: string | null;
  skippedPlayerId: string | null;
  atBatAvgRating?: number | null;
  atBatSuccessRate?: number | null;
  atBatRatingCount?: number;
  questionScore?: {
    avgRating: number | null;
    successRate: number | null;
    composite: number | null;
  } | null;
  question: {
    id: string;
    category: string;
    questionText: string;
    answerFormat: string;
    optionA: string | null;
    optionB: string | null;
    optionC: string | null;
    optionD: string | null;
    correctOption: string | null;
    correctAnswer: string | null;
    imageUrl: string | null;
    imageAttribution: string | null;
    orderingItems: string | null;
    orderingCorrectOrder: string | null;
    orderingDirection: string | null;
    orderingItemValues: string | null;
  } | null;
  answers: Array<{
    id: string;
    leaguePlayerId: string;
    userId: string;
    betAmount: number | null;
    betPlacedAt: string | null;
    answeredAt: string | null;
    selectedOption: string | null;
    freeTextAnswer: string | null;
    isCorrect: boolean | null;
    gradedBy: string | null;
    pointsWon: number;
    f1Points: number;
    placement: number | null;
    fastestLap: boolean;
    isAbsent: boolean;
    powerUpType: string | null;
    powerUpCost: number;
    powerUpData: string | null;
    cheatSeekerData: string | null;
    questionRating: number | null;
    isBlindBet: boolean;
    leaguePlayer: {
      id: string;
      fakeNickname: string | null;
      user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
    };
  }>;
  flagReview: {
    id: string;
    status: string;
    flaggedById: string;
    objection: string;
  } | null;
  flagUsed: boolean;
  flagWindowOpen: boolean;
  activePlayerCount: number;
  game: {
    id: string;
    number: number;
    status: string;
    totalRounds: number;
    season: {
      id: string;
      number: number;
      league: {
        id: string;
        name: string;
        type: string;
        dailyDeadline: string;
        deadlineTimezone: string;
        answerTimerSeconds: number;
      };
    };
    playerStates: Array<{
      leaguePlayerId: string;
      points: number;
      totalF1Points: number;
      leaguePlayer: {
        id: string;
        fakeNickname: string | null;
        user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
      };
    }>;
    battingOrder: Array<{
      position: number;
      leaguePlayer: {
        id: string;
        fakeNickname: string | null;
        user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
      };
    }>;
  };
}

export default function GamePage() {
  useRequireProfile();
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const gameId = params.id as string;
  const actAsPlayerId = searchParams.get("actAs");
  const initialRoundId = searchParams.get("round");

  const [game, setGame] = useState<GameData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(initialRoundId);
  const [sheet, setSheet] = useState<null | "scores" | "rounds">(null);
  const [startingNext, setStartingNext] = useState(false);
  const [nextError, setNextError] = useState("");
  const [roundDataCache, setRoundDataCache] = useState<Map<string, RoundData>>(new Map());
  const prevActiveRoundIdRef = useRef<string | null>(null);

  // Determine active round from game data
  const getActiveRound = useCallback((gameData: GameData) => {
    const nonCancelled = gameData.rounds.filter((r) => !r.isCancelled);
    return (
      nonCancelled.find((r) => r.status !== "pending" && r.status !== "graded") ||
      nonCancelled[nonCancelled.length - 1] ||
      gameData.rounds[gameData.rounds.length - 1]
    );
  }, []);

  // Graded rounds rarely change; only the selected and active rounds are
  // re-read on refresh. Regrades and late facts refresh the selected round.
  const cachedIdsRef = useRef<Set<string>>(new Set());

  const applyRound = useCallback((data: RoundData) => {
    cachedIdsRef.current.add(data.id);
    setRoundDataCache((prev) => new Map(prev).set(data.id, data));
  }, []);

  const fetchRoundData = useCallback(
    async (roundId: string): Promise<RoundData | null> => {
      try {
        const roundActAs = actAsPlayerId ? `?actAs=${actAsPlayerId}` : "";
        const res = await fetch(`/api/rounds/${roundId}${roundActAs}`);
        if (!res.ok) return null;
        const data = await res.json();
        applyRound(data);
        return data;
      } catch {
        return null;
      }
    },
    [actAsPlayerId, applyRound]
  );

  const fetchGame = useCallback(async () => {
    try {
      // The selected round can load alongside the game once it is known.
      const gameActAs = actAsPlayerId ? `?actAs=${actAsPlayerId}` : "";
      const [res] = await Promise.all([
        fetch(`/api/games/${gameId}${gameActAs}`),
        // The game response already carries the active round.
        selectedRoundId && selectedRoundId !== prevActiveRoundIdRef.current ? fetchRoundData(selectedRoundId) : null,
      ]);
      if (!res.ok) throw new Error();
      const { activeRound: activeRoundPayload, ...gameData }: GameData & { activeRound?: RoundData | null } = await res.json();
      setGame(gameData);
      if (activeRoundPayload) applyRound(activeRoundPayload);

      const activeRound = getActiveRound(gameData);

      // Auto-progress: if active round changed from previous poll
      if (activeRound && prevActiveRoundIdRef.current && prevActiveRoundIdRef.current !== activeRound.id) {
        setSelectedRoundId(activeRound.id);
      }
      prevActiveRoundIdRef.current = activeRound?.id || null;
      if (!selectedRoundId && activeRound) setSelectedRoundId(activeRound.id);

      // Active round (if not just read) plus any graded round not yet cached,
      // for the chart and the previous-round recap.
      const toFetch = new Set<string>();
      if (activeRound && activeRound.id !== activeRoundPayload?.id) toFetch.add(activeRound.id);
      for (const r of gameData.rounds) {
        if (!r.isCancelled && r.status === "graded" && !cachedIdsRef.current.has(r.id)) toFetch.add(r.id);
      }
      if (gameData.previousGameLastRoundId && !cachedIdsRef.current.has(gameData.previousGameLastRoundId)) {
        toFetch.add(gameData.previousGameLastRoundId);
      }
      await Promise.all([...toFetch].map((id) => fetchRoundData(id)));
    } catch {
      router.push("/dashboard");
    } finally {
      setLoading(false);
    }
  }, [gameId, router, selectedRoundId, getActiveRound, fetchRoundData, applyRound, actAsPlayerId]);

  // Effects call the latest fetchGame through a ref so that selecting a round
  // does not trigger another full game load.
  const fetchGameRef = useRef(fetchGame);
  useEffect(() => { fetchGameRef.current = fetchGame; }, [fetchGame]);
  const signedInId = session?.user?.id;

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
    if (signedInId) fetchGameRef.current();
  }, [status, signedInId, gameId, router]);

  // Poll every 45 seconds
  const gameStatus = game?.status;
  useEffect(() => {
    if (!signedInId || !gameStatus) return;
    if (gameStatus === "completed") return;

    let interval: ReturnType<typeof setInterval>;
    const fetchGame = () => fetchGameRef.current();

    const startPolling = () => {
      interval = setInterval(fetchGame, 45000);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearInterval(interval);
      } else {
        fetchGame();
        startPolling();
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [signedInId, gameStatus]);

  // A fact is written a few seconds after grading (or on first view for an
  // older round). Give the recap on screen a brief chance to pick it up with
  // round-only reads: the last graded round while playing, the selected one
  // once the game is over.
  const selectedRecap = selectedRoundId ? roundDataCache.get(selectedRoundId) : undefined;
  const factRecap = (() => {
    if (!game) return undefined;
    if (game.status === "completed") return selectedRecap;
    const graded = game.rounds.filter((r) => !r.isCancelled && r.status === "graded");
    const latest = graded.reduce<typeof graded[number] | null>((a, r) => (!a || r.number > a.number ? r : a), null);
    const id = latest?.id ?? game.previousGameLastRoundId;
    return id ? roundDataCache.get(id) : undefined;
  })();
  const awaitingFactId = factRecap?.status === "graded" && factRecap.question && !factRecap.funFact ? factRecap.id : null;
  const gradeTime = factRecap?.updatedAt;
  // Time the wait from the grade, or from when this page first saw the round
  // without a fact (an older round's fact starts generating on that view).
  const factSeenAt = useRef(new Map<string, number>());
  useEffect(() => {
    if (!awaitingFactId || !gradeTime) return;
    if (!factSeenAt.current.has(awaitingFactId)) factSeenAt.current.set(awaitingFactId, Date.now());
    const since = new Date(Math.max(Date.parse(gradeTime), factSeenAt.current.get(awaitingFactId)!)).toISOString();
    let stopped = false;
    let fetching = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      clearTimeout(timer);
      if (stopped || fetching || document.hidden || attempts >= 5) return;
      const delay = nextFactCheck(since, Date.now());
      if (delay === null) return;
      timer = setTimeout(async () => {
        attempts++;
        fetching = true;
        const round = await fetchRoundData(awaitingFactId!);
        fetching = false;
        if (!round || (round.status === "graded" && !round.funFact)) schedule();
      }, delay);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [awaitingFactId, gradeTime, fetchRoundData]);

  // Handle round selection changes -- fetch data if not cached
  const handleRoundSelect = useCallback(
    async (roundId: string) => {
      setSelectedRoundId(roundId);
      if (!roundDataCache.has(roundId)) {
        await fetchRoundData(roundId);
      }
    },
    [roundDataCache, fetchRoundData]
  );

  if (status === "loading" || loading || !game) {
    return (
      <div className="min-h-screen">
        <NavBar />
        <div className="flex items-center justify-center py-20">
          <div className="animate-pulse text-[#f2a33a]">Loading...</div>
        </div>
      </div>
    );
  }

  const league = game.season.league;
  const isCommissioner = game.myRole === "commissioner";
  const activeRound = getActiveRound(game);
  const currentRoundData = selectedRoundId ? roundDataCache.get(selectedRoundId) : null;

  // Determine myPlayerId (from game API or actAs)
  const myPlayerId = actAsPlayerId
    ? (game.playerStates.find((ps) => ps.leaguePlayerId === actAsPlayerId)?.leaguePlayerId || null)
    : game.myPlayerId;

  const myPlayerState = game.playerStates.find((ps) => ps.leaguePlayerId === myPlayerId);

  const getPlayerName = (playerId: string | null) => {
    if (!playerId) return "TBD";
    const bo = game.battingOrder.find((b) => b.leaguePlayer.id === playerId);
    return bo?.leaguePlayer.fakeNickname || bo?.leaguePlayer.user.nickname || "Unknown";
  };

  // Build batting order for GameControl
  const battingOrder = activeRound
    ? {
        youreUp: getPlayerName(activeRound.atBatPlayerId),
        onDeck: getPlayerName(activeRound.onDeckPlayerId),
        inTheHole: getPlayerName(activeRound.inTheHolePlayerId),
      }
    : undefined;

  // Build scorecard data
  const getPlayerRoundStatus = (leaguePlayerId: string): string => {
    if (!currentRoundData) return "";
    const playerState = game.playerStates.find((ps) => ps.leaguePlayerId === leaguePlayerId);
    // Busted players can answer for a +1 next-game bonus, so reflect their per-round state.
    if (playerState?.isEliminated) {
      const answer = currentRoundData.answers.find((a) => a.leaguePlayerId === leaguePlayerId);
      if (!answer || answer.isAbsent) return "Busted";
      if (answer.answeredAt) {
        if (currentRoundData.status === "graded") {
          return answer.isCorrect ? "Busted ✓ (+1 to next game's balance)" : "Busted ✗";
        }
        return "Busted (answered)";
      }
      return "Busted";
    }
    if (leaguePlayerId === currentRoundData.atBatPlayerId) {
      return currentRoundData.status === "awaiting_question" ? "You're Up" : "Question Submitted";
    }
    const answer = currentRoundData.answers.find((a) => a.leaguePlayerId === leaguePlayerId);
    if (!answer) return "Not bet";
    if (answer.isAbsent) return "Missed";
    if (answer.answeredAt) return answer.isBlindBet ? `Answered (BLIND)` : "Answered";
    if (answer.betPlacedAt) return answer.isBlindBet ? `Bet: ${answer.betAmount} (BLIND)` : `Bet: ${answer.betAmount}`;
    return "Not bet";
  };

  const sortedStandings = [...game.playerStates].sort((a, b) => b.points - a.points || b.bonusEarned - a.bonusEarned);

  // Build game chart data: total game points per round
  const buildGameChartData = () => {
    const gradedRounds = game.rounds
      .filter((r) => !r.isCancelled && r.status === "graded")
      .sort((a, b) => a.number - b.number);

    if (gradedRounds.length < 2) return { data: [], playerNames: [], playerAvatars: {} as Record<string, string>, playerColorMap: {} as Record<string, string> };

    const playerNames = game.playerStates.map(
      (ps) => ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname
    );

    const playerAvatars: Record<string, string> = {};
    const startingByName: Record<string, number> = {};
    for (const ps of game.playerStates) {
      const name = ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname;
      playerAvatars[name] = ps.leaguePlayer.user.avatarUrl || ps.leaguePlayer.user.image || "";
      // Per-player starting points (20 + carryover bonus from prior bust). Fallback for legacy data.
      startingByName[name] = ps.startingPoints ?? STARTING_POINTS;
    }

    const data: Array<Record<string, number | string>> = [];
    const cumulative: Record<string, number> = {};
    const eliminated: Record<string, boolean> = {};
    playerNames.forEach((n) => { cumulative[n] = startingByName[n]; eliminated[n] = false; });

    // Starting point
    const startPoint: Record<string, number | string> = { round: "Start" };
    playerNames.forEach((n) => (startPoint[n] = startingByName[n]));
    data.push(startPoint);

    for (const r of gradedRounds) {
      const rd = roundDataCache.get(r.id);
      if (!rd) continue;
      const point: Record<string, number | string> = { round: r.number };
      for (const ps of game.playerStates) {
        const name = ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname;
        // Once eliminated (hit 0), freeze the line at 0
        if (eliminated[name]) {
          point[name] = 0;
          continue;
        }
        const answer = rd.answers.find((a) => a.leaguePlayerId === ps.leaguePlayerId);
        cumulative[name] = Math.max(0, (cumulative[name] ?? startingByName[name]) + (answer?.pointsWon || 0) - (answer?.powerUpCost || 0));
        point[name] = cumulative[name];
        if (cumulative[name] === 0) eliminated[name] = true;
      }
      data.push(point);
    }

    const playerColorMap: Record<string, string> = {};
    game.playerStates.forEach((ps, i) => {
      playerColorMap[ps.leaguePlayerId] = CHART_COLORS[i % CHART_COLORS.length];
    });

    return { data, playerNames, playerAvatars, playerColorMap };
  };

  const chartInfo = buildGameChartData();

  // Determine if we should show round results (RoundControl + BoxScoreControl)
  const showRoundResults = currentRoundData && (currentRoundData.status === "graded" || currentRoundData.status === "under_review") && currentRoundData.question;

  // Determine which round data to use for the guide (always the active round, not selected)
  const activeRoundData = activeRound ? roundDataCache.get(activeRound.id) : null;
  const selectedRound = game.rounds.find(round => round.id === selectedRoundId) ?? activeRound;
  const viewingHistory = selectedRound && activeRound && selectedRound.id !== activeRound.id;
  // History must never display another round's active wager or answer form.
  const guideRoundData = viewingHistory || game.status === "completed" ? currentRoundData : activeRoundData;

  // Find the previous graded round for "last round results" display
  const getPreviousGradedRound = (): { round: RoundData; fromPreviousGame: boolean } | null => {
    if (!activeRound || game.status === "completed") return null;
    // Only show when actively viewing the current round (not browsing history)
    if (selectedRoundId && selectedRoundId !== activeRound.id) return null;
    // Don't show if the active round itself is graded (results already visible)
    if (activeRoundData?.status === "graded") return null;
    const nonCancelled = game.rounds.filter((r) => !r.isCancelled);
    const activeIdx = nonCancelled.findIndex((r) => r.id === activeRound.id);
    // Walk backwards to find the most recent graded round within this game
    for (let i = activeIdx - 1; i >= 0; i--) {
      if (nonCancelled[i].status === "graded") {
        const rd = roundDataCache.get(nonCancelled[i].id);
        return rd ? { round: rd, fromPreviousGame: false } : null;
      }
    }
    // Fall back to previous game's last round
    if (game.previousGameLastRoundId) {
      const rd = roundDataCache.get(game.previousGameLastRoundId);
      return rd ? { round: rd, fromPreviousGame: true } : null;
    }
    return null;
  };
  const previousGradedRoundInfo = getPreviousGradedRound();
  const previousGradedRound = previousGradedRoundInfo?.round ?? null;

  // When the player has a move to make, it leads. Otherwise, the last result
  // they haven't acted on is the most interesting thing on the screen.
  const myActiveAnswer = activeRoundData?.answers.find((a) => a.leaguePlayerId === myPlayerId);
  const needsMe = !!activeRoundData && game.status === "active" && (
    activeRoundData.atBatPlayerId === myPlayerId
      ? activeRoundData.status === "awaiting_question"
      : (activeRoundData.status === "question_submitted" || activeRoundData.status === "category_revealed") && !myActiveAnswer?.answeredAt
  );
  const lastRecap = previousGradedRound?.question ? previousGradedRound : null;
  // Which in-between moment this is decides the order of the cards.
  const phase: "history" | "game-over" | "my-move" | "between-rounds" | "in-round" =
    viewingHistory ? "history"
    : game.status === "completed" ? "game-over"
    : needsMe ? "my-move"
    : activeRoundData?.status === "awaiting_question" ? "between-rounds"
    : "in-round";
  // A new game with nothing graded yet: the story so far is the last game.
  const freshGame = !game.rounds.some((r) => !r.isCancelled && r.status === "graded");

  // In a test league every fake player shares the commissioner's account;
  // commissioner tools belong to the commissioner, not whoever they act as.
  const actedAs = actAsPlayerId ? game.playerStates.find((ps) => ps.leaguePlayerId === actAsPlayerId)?.leaguePlayer : undefined;
  const actingAsFake = !!actedAs && (!!actedAs.isFake || !!actedAs.fakeNickname);
  const actsAsCommissioner = isCommissioner && !actingAsFake;

  const names = new Map<string, { name: string; avatar: string | null }>();
  for (const st of game.seasonSummary?.standings ?? []) names.set(st.leaguePlayerId, { name: st.name, avatar: st.avatar });
  for (const ps of game.playerStates) {
    names.set(ps.leaguePlayerId, { name: ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname, avatar: ps.leaguePlayer.user.avatarUrl || ps.leaguePlayer.user.image });
  }
  const who = (id: string) => names.get(id) ?? { name: "Player", avatar: null };

  // Your win or loss on the last round shows as the change on your row.
  const lastRoundOfThisGame = phase === "game-over"
    ? (currentRoundData?.status === "graded" ? currentRoundData : null)
    : (lastRecap && !previousGradedRoundInfo?.fromPreviousGame ? lastRecap : null);
  const changeNote = (id: string) => {
    const a = lastRoundOfThisGame?.answers.find((x) => x.leaguePlayerId === id);
    const delta = a ? a.pointsWon - (a.powerUpCost || 0) : 0;
    return delta ? [{ text: `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`, tone: (delta > 0 ? "up" : "down") as "up" | "down" }] : [];
  };
  const gameScoreRows: StandingRow[] = sortedStandings.map((ps) => ({
    id: ps.leaguePlayerId, ...who(ps.leaguePlayerId), value: ps.points, busted: ps.isEliminated, notes: changeNote(ps.leaguePlayerId),
  }));
  const finalRows = (states: Array<{ leaguePlayerId: string; points: number; bonusEarned: number; totalF1Points: number; isEliminated: boolean }>, withChange: boolean): StandingRow[] =>
    [...states].sort((a, b) => b.points - a.points || b.bonusEarned - a.bonusEarned).map((ps) => ({
      id: ps.leaguePlayerId, ...who(ps.leaguePlayerId), value: ps.points, busted: ps.isEliminated,
      notes: [...(withChange ? changeNote(ps.leaguePlayerId) : []), { text: `+${ps.totalF1Points} season`, tone: "earned" as const }],
    }));
  const season = game.seasonSummary;
  const seasonDone = season?.status === "completed";
  const seasonRows: StandingRow[] = (season?.standings ?? []).map((st) => ({ id: st.leaguePlayerId, name: st.name, avatar: st.avatar, value: st.seasonPoints }));

  const gameScoreCard = (
    <StandingsCard label="Game score" title="Game score" rows={gameScoreRows} myId={myPlayerId} />
  );
  const thisGameFinalCard = (
    <StandingsCard label="Game final" title={`Game ${game.number} final`} rows={finalRows(game.playerStates, true)} myId={myPlayerId} crown />
  );
  const previousGameFinalCard = game.previousGame ? (
    <StandingsCard label="Game final" title={`Game ${game.previousGame.number} final`} rows={finalRows(game.previousGame.playerStates, false)} myId={myPlayerId} crown />
  ) : null;
  const seasonCard = season && seasonRows.length > 0 ? (
    <StandingsCard label="Season standings" crown={seasonDone} myId={myPlayerId} rows={seasonRows}
      title={seasonDone ? `Season ${season.number} champion` : `Season ${season.number}`}
      subtitle={seasonDone ? undefined : `Season points after ${season.gamesCompleted} of ${season.gamesPerSeason} games`}>
      {seasonDone && (
        <Link href={`/leagues/${league.id}/hall-of-fame`} className="btn-secondary w-full mt-2 text-center">Hall of Fame</Link>
      )}
    </StandingsCard>
  ) : null;
  // What happens next once a game is over.
  const nextStep = phase !== "game-over" ? null
    : game.nextGame ? (
      <Link href={`/games/${game.nextGame.id}`} className="btn-primary w-full mb-6 text-center">
        {game.nextGame.seasonNumber === game.season.number ? `Go to game ${game.nextGame.number}` : `Go to season ${game.nextGame.seasonNumber}`}
      </Link>
    ) : seasonDone ? (
      actsAsCommissioner ? <Link href={`/leagues/${league.id}`} className="btn-primary w-full mb-6 text-center">Start season {game.season.number + 1}</Link> : null
    ) : actsAsCommissioner ? (
      <button type="button" className="btn-primary w-full mb-6" disabled={startingNext} onClick={async () => {
        setStartingNext(true);
        const res = await fetch(`/api/leagues/${league.id}/next-game`, { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.gameId) router.push(`/games/${data.gameId}`);
        else { setStartingNext(false); setNextError(data.error || "The next game didn't start. Try again."); }
      }}>
        {startingNext ? "Starting" : `Start game ${game.number + 1}`}
      </button>
    ) : (
      <p className="text-center text-[var(--mist)] mb-6">Game {game.number + 1} starts when the commissioner starts it.</p>
    );

  const guide = (
    <GuideControl
          key={guideRoundData?.id}
          mode="game"
          round={guideRoundData || null}
          myPlayerId={myPlayerId}
          myPlayerState={myPlayerState ? { leaguePlayerId: myPlayerState.leaguePlayerId, points: myPlayerState.points, isEliminated: myPlayerState.isEliminated, blindBetUsed: myPlayerState.blindBetUsed, bonusEarned: myPlayerState.bonusEarned } : null}
          allPlayerStates={game.playerStates.map((ps) => ({ leaguePlayerId: ps.leaguePlayerId, points: ps.points, isEliminated: ps.isEliminated }))}
          isCommissioner={actsAsCommissioner}
          leagueId={league.id}
          leagueType={league.type}
          answerTimerSeconds={league.answerTimerSeconds}
          actAsPlayerId={actAsPlayerId}
          onRefresh={fetchGame}
          onRoundUpdate={applyRound}
          playerNames={Object.fromEntries(game.playerStates.map(ps => [ps.leaguePlayerId, ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname]))}
          atBatPlayerName={activeRound ? getPlayerName(activeRound.atBatPlayerId) : undefined}
          roundNumber={guideRoundData?.number}
          gameNumber={game.number}
          autoSkipEnabled={league.autoSkipEnabled}
          roundUpdatedAt={guideRoundData?.updatedAt}
          quietHours={game.quietHours ?? null}
        />
  );

  return (
    <div className="min-h-screen">
      <NavBar />
      <AutoSkipAnnouncementModal leagueId={league.id} />
      <main className={styles.board}>
        {/* Test mode banner */}
        {league.type === "test" && (
          <div className="card p-3 mb-4 border-purple-500/30 flex items-center justify-between gap-3">
            <span className="text-xs text-purple-400 font-semibold flex-shrink-0">TEST MODE</span>
            <select
              value={actAsPlayerId || ""}
              onChange={(e) => {
                const newActAs = e.target.value;
                const url = newActAs
                  ? `/games/${gameId}?actAs=${newActAs}`
                  : `/games/${gameId}`;
                router.push(url);
              }}
              className="input-field text-sm flex-1 min-w-0"
            >
              <option value="">Commissioner (you)</option>
              {game.playerStates.map((ps) => (
                <option key={ps.leaguePlayerId} value={ps.leaguePlayerId}>
                  {ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname}
                </option>
              ))}
            </select>
            <Link
              href={`/leagues/${league.id}`}
              className="text-xs text-purple-400 hover:text-purple-300 flex-shrink-0"
            >
              &larr; League
            </Link>
          </div>
        )}

        {/* Late Join Banner */}
        {game.canJoinLate && !myPlayerState && (
          <div className="card p-4 mb-4 border-amber-500/30 bg-amber-500/5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">Game in progress</p>
                <p className="text-xs text-[#b9b1d3]">Jump in now — you can still join until the first round is graded.</p>
              </div>
              <button
                onClick={async () => {
                  try {
                    const res = await fetch(`/api/games/${game.id}/join`, { method: "POST" });
                    if (res.ok) {
                      fetchGame();
                    } else {
                      const data = await res.json();
                      alert(data.error || "Failed to join game");
                    }
                  } catch {
                    alert("Failed to join game");
                  }
                }}
                className="btn-primary text-sm whitespace-nowrap"
              >
                Join Game
              </button>
            </div>
          </div>
        )}

        <header className={styles.masthead}>
          <div className={styles.leagueLine}>
            <Link href={`/leagues/${league.id}`}>{league.name}</Link>
            <ShareButton leagueId={league.id} type={selectedRoundId ? "round" : "game"}
              entityId={selectedRoundId || game.id} title={league.name} />
          </div>
          <div className={styles.roundLine}>
            <div>
              <p className={styles.kicker}>Season {game.season.number}, game {game.number}</p>
              <h1 className="font-display">Round {selectedRound?.number ?? "—"}<span className={styles.of}> of {game.totalRounds}</span></h1>
            </div>
            {myPlayerState && <ScoreBalance key={myPlayerState.leaguePlayerId} points={myPlayerState.points} />}
          </div>
        </header>

        {/* Guide Control */}
        {viewingHistory && activeRound && game.status === "active" && (
          <button type="button" className="btn-secondary mb-4" onClick={() => handleRoundSelect(activeRound.id)}>
            Return to current round
          </button>
        )}
        {/* Each in-between moment shows, in order: what just happened, where
            everyone stands, and what's next. See docs in PRD-DEC26.md. */}
        {phase === "game-over" && <>
          {thisGameFinalCard}
          {seasonCard}
          {nextStep}
          {nextError && <p role="alert" className="text-red-300 text-sm bg-red-500/10 rounded-xl p-3 mb-4">{nextError}</p>}
        </>}

        {/* Someone else is up: where everyone stands leads. */}
        {phase === "between-rounds" && (freshGame ? <>{previousGameFinalCard}{seasonCard}</> : gameScoreCard)}
        {(phase === "my-move" || phase === "in-round") && freshGame && previousGameFinalCard}

        {/* The current step: a move to make, who's asking, or a flag vote. A
            graded round's commissioner tools sit at the bottom instead. */}
        {guideRoundData?.status !== "graded" && (!viewingHistory || currentRoundData?.status === "under_review") && guide}

        {/* After your move or your locked-in answer: the score, then last round. */}
        {(phase === "my-move" || phase === "in-round") && (freshGame ? seasonCard : gameScoreCard)}

        {/* The previous round, with its answer, flag and fact, under the current step. */}
        {lastRecap && (phase === "my-move" || phase === "between-rounds" || phase === "in-round") && (
          <div className="mb-6">
            <p className="text-[var(--mist)] mb-2 text-center">
              Last round{previousGradedRoundInfo?.fromPreviousGame ? ` of game ${game.number - 1}` : ""}
            </p>
            <RoundControl
              key={lastRecap.id}
              round={lastRecap}
              myPlayerId={myPlayerId}
              flagUsed={lastRecap.flagUsed}
              flagWindowOpen={lastRecap.flagWindowOpen}
              activePlayerCount={lastRecap.activePlayerCount}
              actAsPlayerId={actAsPlayerId}
              onRefresh={fetchGame}
              isCommissioner={actsAsCommissioner}
            />
            <div className="mt-4">
              <BoxScoreControl
                answers={lastRecap.answers}
                question={lastRecap.question!}
                myPlayerId={myPlayerId}
                categoryRevealAt={lastRecap.categoryRevealAt}
              />
            </div>
          </div>
        )}

        {/* A graded round on its own: the game's last round, or one picked from history. */}
        {showRoundResults && currentRoundData && (phase === "game-over" || phase === "history" || currentRoundData.status === "under_review") && (
          <div className="mb-6">
            {phase === "game-over" && <p className="text-[var(--mist)] mb-2 text-center">Last round</p>}
            <RoundControl
              key={currentRoundData.id}
              round={currentRoundData}
              myPlayerId={myPlayerId}
              flagUsed={currentRoundData.flagUsed}
              flagWindowOpen={currentRoundData.flagWindowOpen}
              activePlayerCount={currentRoundData.activePlayerCount}
              actAsPlayerId={actAsPlayerId}
              onRefresh={fetchGame}
              isCommissioner={actsAsCommissioner}
            />
            {currentRoundData.question && (
              <div className="mt-4">
                <BoxScoreControl
                  answers={currentRoundData.answers}
                  eliminatedPlayerIds={new Set(game.playerStates.filter((ps) => ps.isEliminated).map((ps) => ps.leaguePlayerId))}
                  question={currentRoundData.question}
                  myPlayerId={myPlayerId}
                  categoryRevealAt={currentRoundData.categoryRevealAt}
                />
              </div>
            )}
          </div>
        )}

        {/* Fixing a graded round is the commissioner's job, and rarely needed. */}
        {guideRoundData?.status === "graded" && actsAsCommissioner && guide}

        <nav className={styles.dock} aria-label="Game">
          <button type="button" data-active={sheet === null} onClick={() => { setSheet(null); if (activeRound) handleRoundSelect(activeRound.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20 L10 8 L14 14 L17 10 L21 20 Z" /></svg>Round
          </button>
          <button type="button" data-active={sheet === "scores"} onClick={() => setSheet(sheet === "scores" ? null : "scores")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 V12 M10 20 V5 M16 20 V9 M22 20 H2" /></svg>Scores
          </button>
          <button type="button" data-active={sheet === "rounds"} onClick={() => setSheet(sheet === "rounds" ? null : "rounds")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6 H20 M4 12 H20 M4 18 H14" /></svg>Rounds
          </button>
          <Link href={`/leagues/${league.id}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 H16 V9 A4 4 0 0 1 8 9 Z M12 13 V17 M8 20 H16 M8 6 H4 A3 3 0 0 0 8 10 M16 6 H20 A3 3 0 0 1 16 10" /></svg>Season
          </Link>
        </nav>

        {sheet && <div className={styles.scrim} onClick={() => setSheet(null)} aria-hidden="true" />}
        {sheet === "scores" && (
          <section className={styles.sheet} role="dialog" aria-label="Scores">
            <header><h2 className="font-display">Scores</h2><button type="button" onClick={() => setSheet(null)} aria-label="Close scores">✕</button></header>
            {battingOrder && game.status === "active" && <dl className={styles.order}>
              <div><dt>At bat</dt><dd>{battingOrder.youreUp}</dd></div>
              <div><dt>On deck</dt><dd>{battingOrder.onDeck}</dd></div>
              <div><dt>In the hole</dt><dd>{battingOrder.inTheHole}</dd></div>
            </dl>}
            <ol className={styles.standings}>
              {sortedStandings.map((ps, i) => (
                <li key={ps.leaguePlayerId} data-me={ps.leaguePlayerId === myPlayerId || undefined}>
                  <span className={styles.rank}>{i + 1}</span>
                  <Avatar src={ps.leaguePlayer.user.avatarUrl || ps.leaguePlayer.user.image} name={ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname} size="sm" />
                  <span className={styles.who}>
                    <span style={chartInfo.playerColorMap[ps.leaguePlayerId] ? { color: chartInfo.playerColorMap[ps.leaguePlayerId] } : undefined}>
                      {ps.leaguePlayer.fakeNickname || ps.leaguePlayer.user.nickname}{ps.leaguePlayerId === myPlayerId && " (you)"}
                    </span>
                    {game.status !== "completed" && currentRoundData && <small>{getPlayerRoundStatus(ps.leaguePlayerId)}</small>}
                  </span>
                  <span className={styles.pts}>{ps.points}<small>{game.status === "completed" ? `${ps.totalF1Points} game pts` : "balance"}</small></span>
                </li>
              ))}
            </ol>
            {chartInfo.data.length >= 2 && (
              <GameChart data={chartInfo.data} playerNames={chartInfo.playerNames} playerAvatars={chartInfo.playerAvatars} />
            )}
            <div className={styles.sheetLinks}>
              <Link href={`/leagues/${league.id}`}>Season {game.season.number} standings</Link>
              <Link href={`/leagues/${league.id}/hall-of-fame`}>Hall of Fame</Link>
            </div>
          </section>
        )}
        {sheet === "rounds" && (
          <section className={styles.sheet} role="dialog" aria-label="Rounds">
            <header><h2 className="font-display">Rounds</h2><button type="button" onClick={() => setSheet(null)} aria-label="Close rounds">✕</button></header>
            <ul className={styles.roundList}>
              {game.rounds.map(round => (
                <li key={round.id}>
                  <button type="button" disabled={round.isCancelled || round.status === "pending"} data-selected={round.id === selectedRound?.id || undefined}
                    onClick={() => { setSheet(null); handleRoundSelect(round.id); }}>
                    <span className="font-display">Round {round.number}</span>
                    <span>{round.question ? <FormatTag format={round.question.answerFormat} /> : null}</span>
                    <small>{round.isCancelled ? "Cancelled" : round.status === "graded" ? round.question?.category ?? "Final" : round.id === activeRound?.id ? "Now playing" : "Upcoming"}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
