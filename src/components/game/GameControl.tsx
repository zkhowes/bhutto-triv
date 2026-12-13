"use client";

import Link from "next/link";
import Avatar from "@/components/ui/Avatar";

interface RoundInfo { id: string; number: number; status: string; isCancelled: boolean }
interface PlayerSnippet { leaguePlayerId: string; nickname: string; avatarUrl: string | null; points: number }

interface GameControlProps {
  seasonNumber: number;
  gameNumber: number;
  gameId: string;
  gameStatus: string;
  rounds: RoundInfo[];
  totalRounds: number;
  mode?: "league";
  leagueId?: string;
  topPlayers?: PlayerSnippet[];
  actAsParam?: string;
}

/** The league page's view of the current game: where it stands and the way in. */
export default function GameControl({ seasonNumber, gameNumber, gameId, gameStatus, rounds, totalRounds, topPlayers, actAsParam = "" }: GameControlProps) {
  const live = rounds.filter(r => !r.isCancelled);
  const current = live.find(r => r.status !== "pending" && r.status !== "graded");
  const done = live.filter(r => r.status === "graded").length;
  const active = gameStatus === "active" || gameStatus === "in_progress";
  const withActAs = (href: string) => actAsParam ? `${href}${href.includes("?") ? "&" : "?"}${actAsParam.slice(1)}` : href;

  return (
    <section className="card p-5 mb-6" aria-label="Current game">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl sm:text-3xl text-[var(--snow)]">Season {seasonNumber}, game {gameNumber}</h2>
        <span className="text-sm text-[var(--haze)] shrink-0">
          {active ? (current ? `Round ${current.number} of ${totalRounds}` : `${done} of ${totalRounds} played`) : "Finished"}
        </span>
      </div>

      <ol className="flex gap-1.5 mt-3" aria-label="Rounds">
        {rounds.map(r => {
          const state = r.isCancelled ? "thrown out" : r.status === "graded" ? "played" : r.status === "pending" ? "to come" : "in play";
          const cls = r.isCancelled ? "bg-[#3a3163]/40" : r.status === "graded" ? "bg-[var(--saffron)]" : r.status === "pending" ? "bg-[#3a3163]" : "bg-[var(--lamp)] animate-pulse-slow";
          return (
            <li key={r.id} className="flex-1">
              <Link href={withActAs(`/games/${gameId}?round=${r.id}`)} aria-label={`Round ${r.number}, ${state}`}
                className={`block h-2 rounded-full ${cls}`} />
            </li>
          );
        })}
      </ol>

      {topPlayers && topPlayers.length > 0 && (
        <ol className="mt-4 grid gap-1.5" aria-label="Leading this game">
          {topPlayers.slice(0, 3).map((p, i) => (
            <li key={p.leaguePlayerId} className="flex items-center gap-3">
              <span className={`w-5 font-display text-lg ${i === 0 ? "text-[var(--lamp)]" : "text-[var(--haze)]"}`}>{i + 1}</span>
              <Avatar src={p.avatarUrl} name={p.nickname} size="sm" />
              <span className="flex-1 text-[var(--snow)] truncate">{p.nickname}</span>
              <span className="font-display text-lg text-[var(--lamp)]">{p.points}</span>
            </li>
          ))}
        </ol>
      )}

      {active && (
        <Link href={withActAs(`/games/${gameId}`)} className="btn-primary block text-center mt-5">Go to the game</Link>
      )}
    </section>
  );
}
