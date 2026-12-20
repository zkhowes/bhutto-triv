"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";

interface Standing {
  leaguePlayerId: string;
  nickname: string;
  avatarUrl: string | null;
  points: number;
  seasonPoints: number;
  isEliminated: boolean;
}

interface PublicRound {
  id: string;
  number: number;
  status: string;
  question: {
    category?: string;
    answerFormat?: string;
    questionText?: string;
    correctAnswer?: string | null;
    imageUrl?: string | null;
  } | null;
  answers: Array<{
    nickname: string;
    isCorrect: boolean | null;
    pointsWon: number;
    placement: number | null;
    fastestLap: boolean;
    isAbsent: boolean;
  }>;
}

interface ShareData {
  type: string;
  league: { id: string; name: string; type: string };
  invitation?: { inviteCode: string };
  snapshot?: {
    title: string;
    subtitle: string;
    status: string;
    hasCompletedGame: boolean;
    latestGameNumber?: number | null;
    standings: Standing[];
    rounds: PublicRound[];
  };
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SharePage() {
  const router = useRouter();
  const params = useParams();
  const token = params.token as string;
  const [data, setData] = useState<ShareData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/share/" + token)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Link not found");
        return body as ShareData;
      })
      .then((body) => {
        if (body.type === "invitation" && body.invitation) {
          router.replace("/leagues/join/" + body.invitation.inviteCode);
          return;
        }
        setData(body);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "This link is invalid or has expired."));
  }, [token, router]);

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="card p-8 text-center max-w-sm">
          <p className="text-red-400 mb-4">{error}</p>
          <Link href="/" className="btn-primary inline-block">Go Home</Link>
        </div>
      </main>
    );
  }

  if (!data?.snapshot) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-[#f2a33a] text-xl">Loading scoreboard…</div>
      </main>
    );
  }

  const { snapshot } = data;
  return (
    <main className="min-h-screen pb-16">
      <header className="border-b border-[#3a3163] bg-[#17132e]/95">
        <div className="max-w-4xl mx-auto px-4 py-5 flex items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-xl font-black tracking-tight">
              <span className="text-[#f2a33a]">BHUTTO</span>{" "}
              <span className="text-[#ffd27f]">WISDOM</span>
            </Link>
            <p className="text-xs text-[#8a82a8] mt-1">Live public scoreboard</p>
          </div>
          <Link href="/demo" className="btn-secondary text-sm">Try the demo</Link>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-8">
        <section className="card p-6 mb-6 bg-gradient-to-br from-[#f2a33a]/10 via-[#1f1a3d] to-[#ffd27f]/5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#ffd27f] mb-1">{data.league.name}</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">{snapshot.title}</h1>
              <p className="text-sm text-[#b9b1d3] mt-1">{snapshot.subtitle}</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#120f26] border border-[#4a3f78] text-xs text-[#b9b1d3]">
              {statusLabel(snapshot.status)}
            </span>
          </div>
        </section>

        <section className="card p-5 mb-6">
          <h2 className="text-xs font-semibold text-[#b9b1d3] uppercase tracking-wider mb-4">Standings</h2>
          {snapshot.standings.length === 0 ? (
            <p className="text-sm text-[#8a82a8]">No standings yet. Check back after the first game begins.</p>
          ) : (
            <div className="space-y-2">
              {snapshot.standings.map((player, index) => (
                <div key={player.leaguePlayerId} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-lg bg-[#17132e]/70 px-3 py-2.5">
                  <span className={"text-center font-bold " + (index === 0 ? "text-[#ffd27f]" : "text-[#8a82a8]")}>{index + 1}</span>
                  <div className="flex items-center gap-3 min-w-0">
                    {player.avatarUrl ? (
                      <Image src={player.avatarUrl} alt="" width={32} height={32} className="rounded-full" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#3a3163] flex items-center justify-center text-xs font-bold text-white">
                        {player.nickname.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <span className={"font-medium truncate " + (player.isEliminated ? "text-[#8a82a8]" : "text-white")}>{player.nickname}</span>
                  </div>
                  <div className="text-right">
                    {snapshot.hasCompletedGame && <p className="font-bold text-white">{player.seasonPoints} <span className="text-xs font-normal text-[#b9b1d3]">game points</span></p>}
                    <p className="text-sm text-[#cfc8e2]">Balance: {player.points}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {snapshot.rounds.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold text-[#b9b1d3] uppercase tracking-wider mb-3 px-1">
              {snapshot.latestGameNumber ? "Latest Game · Game " + snapshot.latestGameNumber : "Rounds"}
            </h2>
            <div className="space-y-3">
              {snapshot.rounds.map((round) => {
                const revealed = round.status === "graded" && round.question?.questionText;
                return (
                  <article key={round.id} className="card p-5">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div>
                        <span className="text-white font-semibold">Round {round.number}</span>
                        {round.question?.category && <span className="ml-2 text-xs text-[var(--saffron)]">{round.question.category}</span>}
                      </div>
                      <span className="text-xs text-[#8a82a8]">{statusLabel(round.status)}</span>
                    </div>
                    {revealed ? (
                      <>
                        {round.question?.imageUrl && (
                          <div className="relative w-full aspect-video mb-4 overflow-hidden rounded-lg bg-[#17132e]">
                            <Image src={round.question.imageUrl} alt="" fill className="object-contain" sizes="(max-width: 896px) 100vw, 896px" />
                          </div>
                        )}
                        <p className="text-white mb-3">{round.question?.questionText}</p>
                        {round.question?.correctAnswer && (
                          <p className="text-sm text-emerald-400 mb-4">Answer: <span className="font-semibold">{round.question.correctAnswer}</span></p>
                        )}
                        {round.answers.length > 0 && (
                          <div className="border-t border-[#3a3163] pt-3 space-y-2">
                            {round.answers.map((answer, index) => (
                              <div key={answer.nickname + "-" + index} className="flex items-center justify-between text-sm">
                                <span className={answer.isAbsent ? "text-[#8a82a8]" : "text-[#b9b1d3]"}>
                                  {answer.placement ? "#" + answer.placement + " " : ""}{answer.nickname}{answer.fastestLap ? " ⚡" : ""}
                                </span>
                                <span className={answer.pointsWon > 0 ? "text-emerald-400" : answer.pointsWon < 0 ? "text-red-400" : "text-[#8a82a8]"}>
                                  {answer.pointsWon > 0 ? "+" : ""}{answer.pointsWon} round {Math.abs(answer.pointsWon) === 1 ? "point" : "points"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-[#8a82a8]">The question and answers stay hidden until this round is final.</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <div className="mt-10 text-center">
          <p className="text-sm text-[#b9b1d3] mb-3">Think you know better?</p>
          <Link href="/" className="btn-primary inline-block">Play Bhutto Wisdom</Link>
        </div>
      </div>
    </main>
  );
}
