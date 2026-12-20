"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import NavBar from "@/components/layout/NavBar";
import Monkdom from "@/components/game/Monkdom";
import Link from "next/link";
import DashboardSkipCountdown from "@/components/game/DashboardSkipCountdown";
import { useRequireProfile } from "@/hooks/useRequireProfile";
import ThinkingFlags from "@/components/brand/ThinkingFlags";

interface LeagueSummary {
  id: string;
  name: string;
  type: string;
  playerCount: number;
  maxPlayers: number;
  myRole: string;
  myLeaguePlayerId: string | null;
  gameId: string | null;
  autoSkipEnabled: boolean;
  quietHours: { enabled: boolean; start: number; end: number; timezone: string };
  currentSeason: { number: number; status: string } | null;
  currentGame: { number: number; status: string; totalRounds: number } | null;
  currentRound: { number: number; status: string } | null;
  activeRound: {
    status: string;
    atBatPlayerId: string | null;
    hasBet: boolean;
    hasAnswered: boolean;
    updatedAt: string;
    paused: boolean;
  } | null;
  myStanding: { isBusted: boolean; place: number | null; total: number } | null;
  inviteCode: string;
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffixes = ["th", "st", "nd", "rd"];
  return `${n}${suffixes[n % 10] ?? "th"}`;
}

const SKIPPABLE_STATUSES = new Set([
  "awaiting_question",
  "question_submitted",
  "category_revealed",
]);

interface LeagueAction { text: string; cta?: string; urgent: boolean }

function getLeagueAction(league: LeagueSummary): LeagueAction | null {
  if (!league.activeRound) {
    if (league.currentSeason?.status !== "active") return { text: "Season not started", urgent: false };
    return league.currentGame?.status === "active" ? null : { text: "Between games", urgent: false };
  }
  const { status, atBatPlayerId, hasBet, hasAnswered, paused } = league.activeRound;
  if (paused) return { text: "Round paused by the commissioner", urgent: false };
  const isAtBat = atBatPlayerId === league.myLeaguePlayerId;
  const answering = status === "question_submitted" || status === "category_revealed";
  if (status === "awaiting_question") {
    return isAtBat ? { text: "Your turn to ask", cta: "Ask", urgent: true } : { text: "Waiting for a question", urgent: false };
  }
  if (answering && !isAtBat && league.myStanding?.isBusted && !hasAnswered) {
    return { text: "Answer for a bonus point", cta: "Answer", urgent: true };
  }
  if (answering && !isAtBat && !hasBet) return { text: "A question is waiting", cta: "Wager", urgent: true };
  if (answering && !isAtBat && !hasAnswered) return { text: "Your wager is in. Answer it", cta: "Answer", urgent: true };
  if (answering) return { text: "Waiting on answers", urgent: false };
  return null;
}

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [leagues, setLeagues] = useState<LeagueSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState("");

  useRequireProfile();

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
  }, [status, router]);

  useEffect(() => {
    if (session?.user) {
      fetch("/api/leagues")
        .then((r) => r.json())
        .then((leagueData) => {
          setLeagues(Array.isArray(leagueData) ? leagueData : []);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [session]);

  const handleJoinLeague = async () => {
    if (!joinCode.trim()) return;
    setJoinError("");
    try {
      const res = await fetch("/api/leagues/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: joinCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "Failed to join league");
        if (data.leagueId) router.push(`/leagues/${data.leagueId}`);
        return;
      }
      router.push(`/leagues/${data.leagueId}`);
    } catch {
      setJoinError("Failed to join league");
    }
  };

  if (status === "loading" || loading) {
    return (
      <div className="min-h-screen">
        <NavBar />
        <div className="flex items-center justify-center py-20">
          <div className="flex items-center gap-3 text-[var(--mist)]"><ThinkingFlags />Loading</div>
        </div>
      </div>
    );
  }

  const handleDeleteLeague = async (leagueId: string, leagueName: string) => {
    if (!confirm(`Delete test league "${leagueName}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/leagues/${leagueId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Failed to delete league");
        return;
      }
      setLeagues((prev) => prev.filter((l) => l.id !== leagueId));
    } catch {
      alert("Failed to delete league");
    }
  };

  const rows = leagues
    .map((league) => ({ league, action: getLeagueAction(league) }))
    .sort((x, y) => Number(!!y.action?.urgent) - Number(!!x.action?.urgent));
  const needCount = rows.filter((r) => r.action?.urgent).length;

  const joinForm = (
    <section aria-label="Start or join a league" className="card p-5">
      <div className="grid gap-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); handleJoinLeague(); }}>
          <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Invite code" aria-label="Invite code" className="input-field flex-1" />
          <button type="submit" className="btn-secondary" disabled={!joinCode.trim()}>Join</button>
        </form>
        {joinError && <p role="alert" className="text-red-300 text-sm">{joinError}</p>}
        <Link href="/leagues/create" className={leagues.length ? "text-center text-[var(--mist)] underline min-h-11 leading-[2.75rem]" : "btn-primary text-center"}>
          Start a new league
        </Link>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen pb-16">
      <NavBar />
      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        <header>
          <h1 className="font-display text-4xl text-[var(--snow)]">
            {session?.user?.nickname || session?.user?.name}
          </h1>
          <p className="text-[var(--mist)] mt-1">
            {leagues.length === 0
              ? "Join your friends' league with their invite code, or start one."
              : needCount === 0
                ? "Nothing needs you right now."
                : needCount === 1 ? "One league needs you." : `${needCount} leagues need you.`}
          </p>
        </header>

        {leagues.length === 0 && joinForm}

        {rows.length > 0 && (
          <ul className="grid gap-3" aria-label="Your leagues">
            {rows.map(({ league, action }, i) => {
              const tileHref = league.gameId && league.currentGame?.status === "active"
                ? `/games/${league.gameId}`
                : `/leagues/${league.id}`;
              const where = [
                league.currentSeason && `Season ${league.currentSeason.number}`,
                league.currentGame && `game ${league.currentGame.number}`,
                league.currentRound && league.currentGame && league.currentGame.status === "active" && `round ${league.currentRound.number} of ${league.currentGame.totalRounds}`,
              ].filter(Boolean).join(", ");
              const showCountdown =
                !!action?.urgent && league.autoSkipEnabled && league.activeRound !== null &&
                !league.activeRound.paused && SKIPPABLE_STATUSES.has(league.activeRound.status);
              return (
                <li key={league.id} className="rise-in" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}>
                  <Link href={tileHref}
                    className={`block rounded-2xl border-2 p-4 transition-colors ${action?.urgent ? "border-[var(--saffron)] bg-[#f2a33a12]" : "border-[#3a3163] bg-[var(--ink)] hover:border-[#5b4f8a]"}`}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-2xl leading-tight text-[var(--snow)]">{league.name}</p>
                        {where && <p className="text-sm text-[var(--haze)] mt-0.5">{where}</p>}
                      </div>
                      {league.myStanding?.isBusted ? (
                        <span className="text-sm font-semibold text-red-300">Busted</span>
                      ) : league.myStanding?.place != null ? (
                        <span className="text-right leading-tight">
                          <span className="block font-display text-2xl text-[var(--lamp)]">{ordinal(league.myStanding.place)}</span>
                          <span className="block text-xs text-[var(--haze)]">of {league.myStanding.total}</span>
                        </span>
                      ) : null}
                    </div>
                    {action && (
                      <div className="flex items-center justify-between gap-3 mt-3">
                        <p className={action.urgent ? "font-semibold text-[var(--snow)]" : "text-[var(--mist)]"}>{action.text}</p>
                        {action.cta && <span className="btn-primary !py-2 !px-5 shrink-0">{action.cta}</span>}
                      </div>
                    )}
                    {showCountdown && (
                      <DashboardSkipCountdown
                        action={league.activeRound!.status === "awaiting_question" ? "auto-skip" : "auto-close"}
                        roundUpdatedAt={league.activeRound!.updatedAt}
                        quietHours={league.quietHours}
                      />
                    )}
                    {(league.myRole === "commissioner" || league.type === "test") && (
                      <div className="flex items-center gap-2 mt-3 text-xs">
                        {league.myRole === "commissioner" && <span className="text-[var(--haze)]">You run this league</span>}
                        {league.type === "test" && <span className="rounded-full border border-[#4a3f78] px-2 py-0.5 text-[var(--mist)]">Test league</span>}
                        {league.type === "test" && league.myRole === "commissioner" && (
                          <button type="button" className="ml-auto min-h-9 px-2 text-red-300 hover:text-red-200"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDeleteLeague(league.id, league.name); }}>
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <Monkdom />
        {leagues.length > 0 && joinForm}
      </main>
    </div>
  );
}
