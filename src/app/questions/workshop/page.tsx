"use client";
import { matchingReviewReceipt } from "@/lib/draft-review-client";

import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useCallback, Suspense } from "react";
import NavBar from "@/components/layout/NavBar";
import QuestionPreviewCard from "@/components/question/QuestionPreviewCard";
import WorkshopEditor, { type WorkshopDraft } from "@/components/question/WorkshopEditor";
import Avatar from "@/components/ui/Avatar";
import StarRating from "@/components/ui/StarRating";
import type { WorkshopVariation } from "@/lib/ai";
import { useRequireProfile } from "@/hooks/useRequireProfile";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Draft {
  id: string;
  category: string | null;
  questionText: string | null;
  answerFormat: string | null;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  correctOption: string | null;
  correctAnswer: string | null;
  correctAnswerUnit: string | null;
  imageUrl: string | null;
  imageSource: string | null;
  imageAttribution: string | null;
  acceptableAnswers: string | null;
  orderingItems: string | null;
  orderingCorrectOrder: string | null;
  orderingDirection: string | null;
  orderingItemValues: string | null;
  useOnNextRound: boolean;
  updatedAt: string;
}

interface PastPlayerResult {
  name: string;
  avatarUrl: string | null;
  isCorrect: boolean | null;
  isAbsent: boolean;
  pointsWon: number;
  selectedOption: string | null;
  freeTextAnswer: string | null;
  betAmount: number | null;
  placement: number | null;
  fastestLap: boolean;
  gradedBy: string | null;
  powerUpType: string | null;
  powerUpCost: number;
  cheatSeekerData: string | null;
  questionRating: number | null;
}

interface PastQuestion {
  roundId: string;
  roundNumber: number;
  gameNumber: number;
  seasonNumber: number;
  leagueName: string;
  leagueId: string;
  question: {
    category: string;
    questionText: string;
    answerFormat: string;
    correctOption: string | null;
    correctAnswer: string | null;
    optionA: string | null;
    optionB: string | null;
    optionC: string | null;
    optionD: string | null;
  };
  avgRating: number | null;
  successRate: number | null;
  createdAt: string;
  playerResults: PastPlayerResult[];
  playedLeagues?: { id: string; name: string }[];
  playedLeagueIds?: string[];
  // Original Question id (when present we treat reuse as a replay link to this id).
  questionId?: string;
}

type BankFilter = "all" | "drafts" | "past";

// ─── Helper: convert draft to WorkshopVariation ──────────────────────────────

function draftToVariation(draft: Draft): WorkshopDraft {
  let acceptableAnswers: string[] = [];
  if (draft.acceptableAnswers) {
    try {
      const arr = JSON.parse(draft.acceptableAnswers);
      if (Array.isArray(arr)) acceptableAnswers = arr;
    } catch {
      // ignore
    }
  }
  let orderingItems: string[] | undefined;
  if (draft.orderingItems) {
    try {
      const arr = JSON.parse(draft.orderingItems);
      if (Array.isArray(arr)) orderingItems = arr;
    } catch { /* ignore */ }
  }
  let orderingCorrectOrder: number[] | undefined;
  if (draft.orderingCorrectOrder) {
    try {
      const arr = JSON.parse(draft.orderingCorrectOrder);
      if (Array.isArray(arr)) orderingCorrectOrder = arr;
    } catch { /* ignore */ }
  }
  let orderingItemValues: Array<string | number | null> | undefined;
  if (draft.orderingItemValues) {
    try {
      const arr = JSON.parse(draft.orderingItemValues);
      if (Array.isArray(arr)) orderingItemValues = arr;
    } catch { /* ignore */ }
  }

  return {
    category: draft.category || "General Knowledge",
    questionText: draft.questionText || "",
    answerFormat: (draft.answerFormat as WorkshopVariation["answerFormat"]) || "multiple_choice",
    optionA: draft.optionA || undefined,
    optionB: draft.optionB || undefined,
    optionC: draft.optionC || undefined,
    optionD: draft.optionD || undefined,
    correctOption: draft.correctOption || undefined,
    correctAnswer: draft.correctAnswer || undefined,
    correctAnswerUnit: draft.correctAnswerUnit || undefined,
    imageUrl: draft.imageUrl || undefined,
    imageSource: draft.imageSource || undefined,
    imageAttribution: draft.imageAttribution || undefined,
    acceptableAnswers,
    orderingItems,
    orderingCorrectOrder,
    orderingDirection: draft.orderingDirection || undefined,
    orderingItemValues,
    difficulty: "medium",
    hook: "",
  };
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function WorkshopPage() {
  return (
    <Suspense fallback={<div className="min-h-screen"><NavBar /></div>}>
      <WorkshopPageInner />
    </Suspense>
  );
}

function WorkshopPageInner() {
  useRequireProfile();
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  // League context for "Use in this league" handoff back to the at-bat submission.
  const ctxLeagueId = searchParams.get("leagueId");
  const ctxRoundId = searchParams.get("roundId");
  const ctxReturnTo = searchParams.get("returnTo");
  const inSubmissionContext = ctxReturnTo === "submit" && !!ctxLeagueId && !!ctxRoundId;

  const [savedFeedback, setSavedFeedback] = useState(false);

  // Bank state
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);

  // Past questions state
  const [pastQuestions, setPastQuestions] = useState<PastQuestion[]>([]);
  const [pastLoading, setPastLoading] = useState(true);
  const [expandedPastId, setExpandedPastId] = useState<string | null>(null);
  const [savingPastId, setSavingPastId] = useState<string | null>(null);

  // Filter state
  const [bankFilter, setBankFilter] = useState<BankFilter>("all");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
  }, [status, router]);

  const loadDrafts = useCallback(async () => {
    try {
      const r = await fetch("/api/questions/drafts");
      const data = await r.json();
      setDrafts(Array.isArray(data) ? data : []);
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  const loadPastQuestions = useCallback(async () => {
    try {
      const url = ctxLeagueId
        ? `/api/questions/history?excludeLeagueId=${encodeURIComponent(ctxLeagueId)}`
        : "/api/questions/history";
      const r = await fetch(url);
      const data = await r.json();
      setPastQuestions(Array.isArray(data.history) ? data.history : []);
    } finally {
      setPastLoading(false);
    }
  }, [ctxLeagueId]);

  useEffect(() => {
    if (session?.user) {
      loadDrafts();
      loadPastQuestions();
    }
  }, [session, loadDrafts, loadPastQuestions]);

  // ── Bank actions ───────────────────────────────────────────────────────────

  const toggleAutoSubmit = async (id: string, current: boolean) => {
    const res = await fetch("/api/questions/drafts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, useOnNextRound: !current }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Could not update auto-submit.");
      return;
    }
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, useOnNextRound: !current } : d))
    );
  };

  const deleteDraft = async (id: string) => {
    setDeletingDraftId(id);
    await fetch(`/api/questions/drafts?id=${id}`, { method: "DELETE" });
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    if (editingDraftId === id) {
      setEditingDraftId(null);
    }
    setDeletingDraftId(null);
  };

  const saveEditedDraft = async (draft: Draft, question: WorkshopDraft) => {
    const res = await fetch("/api/questions/drafts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...question, reviewReceipt: matchingReviewReceipt(question), id: draft.id, useOnNextRound: draft.useOnNextRound }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Could not save draft.");
    await loadDrafts();
    setEditingDraftId(null);
  };

  // ── Past question actions ──────────────────────────────────────────────────

  const savePastToBank = async (pq: PastQuestion) => {
    setSavingPastId(pq.roundId);
    try {
      const body: Record<string, unknown> = {
        category: pq.question.category,
        questionText: pq.question.questionText,
        answerFormat: pq.question.answerFormat,
      };
      if (pq.question.answerFormat === "multiple_choice") {
        body.optionA = pq.question.optionA;
        body.optionB = pq.question.optionB;
        body.optionC = pq.question.optionC;
        body.optionD = pq.question.optionD;
        body.correctOption = pq.question.correctOption;
      } else {
        body.correctAnswer = pq.question.correctAnswer;
      }
      if (pq.questionId) {
        body.isReplay = true;
        body.originalQuestionId = pq.questionId;
      }

      await fetch("/api/questions/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await loadDrafts();
    } finally {
      setSavingPastId(null);
    }
  };

  // Create a draft and hand off to the at-bat submission UX (load via localStorage signal).
  const handoffToSubmission = async (
    payload: Record<string, unknown>,
    targetRoundId: string
  ) => {
    const res = await fetch("/api/questions/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Could not create draft.");
      return false;
    }
    const draft = await res.json();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`bwiz:loadDraft:${targetRoundId}`, draft.id);
    }
    router.push(`/rounds/${targetRoundId}`);
    return true;
  };

  const handoffPastToSubmission = async (pq: PastQuestion) => {
    if (!ctxRoundId) return;
    setSavingPastId(pq.roundId);
    try {
      const body: Record<string, unknown> = {
        category: pq.question.category,
        questionText: pq.question.questionText,
        answerFormat: pq.question.answerFormat,
      };
      if (pq.question.answerFormat === "multiple_choice") {
        body.optionA = pq.question.optionA;
        body.optionB = pq.question.optionB;
        body.optionC = pq.question.optionC;
        body.optionD = pq.question.optionD;
        body.correctOption = pq.question.correctOption;
      } else {
        body.correctAnswer = pq.question.correctAnswer;
      }
      if (pq.questionId) {
        body.isReplay = true;
        body.originalQuestionId = pq.questionId;
      }
      await handoffToSubmission(body, ctxRoundId);
    } finally {
      setSavingPastId(null);
    }
  };

  const saveWorkshopQuestion = async (question: WorkshopDraft) => {
    const reviewed = { ...question, reviewReceipt: matchingReviewReceipt(question) };
    if (inSubmissionContext && ctxRoundId) {
      if (!await handoffToSubmission(reviewed, ctxRoundId)) throw new Error("Could not open the draft in your round.");
      return;
    }
    const res = await fetch("/api/questions/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reviewed),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Could not save draft.");
    await loadDrafts();
    setSavedFeedback(true);
  };

  const getOptionText = (q: PastQuestion["question"], key: string | null): string => {
    if (!key) return "";
    const map: Record<string, string | null> = {
      A: q.optionA,
      B: q.optionB,
      C: q.optionC,
      D: q.optionD,
    };
    return map[key] || key;
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  const bankLoading = draftsLoading || pastLoading;
  const totalCount = drafts.length + pastQuestions.length;

  return (
    <div className="min-h-screen">
      <NavBar />
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-10">
        {inSubmissionContext && ctxRoundId && (
          <div className="card p-3 flex items-center justify-between gap-3 bg-[#0f1a2e] border border-[#2a5a8f]">
            <p className="text-sm text-[#a0a0b8]">
              Workshopping a question for the current round.
            </p>
            <button
              onClick={() => router.push(`/rounds/${ctxRoundId}`)}
              className="text-xs text-[#4fc3f7] hover:text-white font-medium"
            >
              ← Back to submission
            </button>
          </div>
        )}

        {/* ── Workshop ── */}
        <section>
          <div className="mb-1">
            <h1 className="text-xl font-bold text-white">
              Question Workshop
            </h1>
          </div>
          <WorkshopEditor actionLabel={inSubmissionContext ? "Use in this round" : "Add to Bank"}
            onUse={saveWorkshopQuestion} />
          {savedFeedback && <p className="mt-2 text-sm text-emerald-400" role="status">Question added to your bank.</p>}
        </section>

        {/* ── Question Bank ── */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-white">Question Bank</h2>
              <p className="text-sm text-[#a0a0b8]">
                Saved questions and past rounds
              </p>
            </div>
            {!bankLoading && totalCount > 0 && (
              <span className="text-sm text-[#666680]">
                {totalCount} question{totalCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* Filter tabs */}
          {!bankLoading && totalCount > 0 && (
            <div className="flex gap-2 mb-4">
              {(["all", "drafts", "past"] as BankFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setBankFilter(f)}
                  className={`text-xs px-3 py-1.5 rounded-full transition-all ${
                    bankFilter === f
                      ? "bg-[#e94560]/20 text-[#e94560] font-bold"
                      : "bg-[#1e3a5f] text-[#a0a0b8] hover:text-white"
                  }`}
                >
                  {f === "all" ? "All" : f === "drafts" ? `Drafts (${drafts.length})` : `Past (${pastQuestions.length})`}
                </button>
              ))}
            </div>
          )}

          {bankLoading ? (
            <div className="card p-8 text-center animate-pulse text-[#e94560]">
              Loading...
            </div>
          ) : totalCount === 0 ? (
            <div className="card p-8 text-center text-[#666680]">
              <p>No saved questions yet. Use the workshop above to create some!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Draft questions */}
              {(bankFilter === "all" || bankFilter === "drafts") && drafts.map((draft) => {
                const isEditing = editingDraftId === draft.id;

                return (
                  <div key={draft.id} className="space-y-3">
                    {/* Card preview */}
                    <div className="relative">
                      <QuestionPreviewCard
                        category={draft.category || "General Knowledge"}
                        questionText={draft.questionText || "Untitled draft"}
                        answerFormat={
                          (draft.answerFormat as WorkshopVariation["answerFormat"]) ||
                          "multiple_choice"
                        }
                        optionA={draft.optionA || undefined}
                        optionB={draft.optionB || undefined}
                        optionC={draft.optionC || undefined}
                        optionD={draft.optionD || undefined}
                        correctOption={draft.correctOption || undefined}
                        correctAnswer={draft.correctAnswer || undefined}
                        orderingItems={draft.orderingItems ? (() => { try { return JSON.parse(draft.orderingItems!); } catch { return undefined; } })() : undefined}
                        orderingDirection={draft.orderingDirection || undefined}
                        orderingItemValues={draft.orderingItemValues ? (() => { try { const a = JSON.parse(draft.orderingItemValues!); return Array.isArray(a) ? a : undefined; } catch { return undefined; } })() : undefined}
                        difficulty="medium"
                        hook=""
                        compact
                      />

                      {/* Overlay badges and actions */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        {draft.useOnNextRound && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full bg-[#e94560]/20 text-[#e94560]">
                            Auto ON
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex gap-2 px-1">
                      <button
                        onClick={() => toggleAutoSubmit(draft.id, draft.useOnNextRound)}
                        className={`text-xs px-2 py-1 rounded transition-all ${
                          draft.useOnNextRound
                            ? "bg-[#e94560]/20 text-[#e94560]"
                            : "bg-[#1e3a5f] text-[#a0a0b8] hover:text-white"
                        }`}
                      >
                        {draft.useOnNextRound ? "Auto ON" : "Auto"}
                      </button>
                      <button
                        onClick={() =>
                          isEditing
                            ? setEditingDraftId(null)
                            : setEditingDraftId(draft.id)
                        }
                        className="text-xs px-2 py-1 rounded bg-[#1e3a5f] text-[#a0a0b8] hover:text-white"
                      >
                        {isEditing ? "Done" : "Edit"}
                      </button>
                      <button
                        onClick={() => deleteDraft(draft.id)}
                        disabled={deletingDraftId === draft.id}
                        className="text-xs text-red-400 hover:text-red-300"
                      >
                        {deletingDraftId === draft.id ? "..." : "Delete"}
                      </button>
                    </div>

                    {isEditing && (
                      <div className="card p-4">
                        <WorkshopEditor initialDraft={draftToVariation(draft)} actionLabel="Save draft"
                          onUse={question => saveEditedDraft(draft, question)} />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Past questions */}
              {(bankFilter === "all" || bankFilter === "past") && pastQuestions.map((pq) => {
                const isExpanded = expandedPastId === pq.roundId;

                return (
                  <div key={pq.roundId} className="space-y-2">
                    <div className="card p-4">
                      {/* Header badges */}
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-bold uppercase">
                          Past
                        </span>
                        <span className="text-xs text-[#666680]">
                          {pq.leagueName} &middot; S{pq.seasonNumber}G{pq.gameNumber}R{pq.roundNumber}
                        </span>
                        {pq.playedLeagues && pq.playedLeagues.length > 1 && (
                          <span className="text-xs text-[#666680]">
                            Played in: {pq.playedLeagues.map((l) => l.name).join(", ")}
                          </span>
                        )}
                        {pq.avgRating != null && (
                          <span className="ml-auto flex items-center gap-1">
                            <StarRating value={pq.avgRating} size="sm" />
                          </span>
                        )}
                      </div>

                      {/* Question content */}
                      <p className="text-xs text-[#a0a0b8] uppercase tracking-wider mb-0.5">
                        {pq.question.category}
                      </p>
                      <p className="text-white text-sm font-medium mb-2">
                        {pq.question.questionText}
                      </p>

                      {/* MC options if applicable */}
                      {pq.question.answerFormat === "multiple_choice" && (
                        <div className="space-y-1 mb-2">
                          {(["A", "B", "C", "D"] as const).map((opt) => {
                            const text = pq.question[`option${opt}` as keyof typeof pq.question];
                            if (!text) return null;
                            const isCorrect = pq.question.correctOption === opt;
                            return (
                              <div
                                key={opt}
                                className={`text-xs px-2 py-1 rounded ${
                                  isCorrect
                                    ? "bg-emerald-500/10 text-emerald-400"
                                    : "text-[#a0a0b8]"
                                }`}
                              >
                                {opt}. {text} {isCorrect && "  ✓"}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Correct answer for non-MC */}
                      {pq.question.answerFormat !== "multiple_choice" && pq.question.correctAnswer && (
                        <p className="text-xs text-emerald-400 mb-2">
                          Answer: {pq.question.correctAnswer}
                        </p>
                      )}

                      {/* Stats + actions row */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 text-xs text-[#666680]">
                          {pq.successRate != null && (
                            <span>{Math.round(pq.successRate * 100)}% correct</span>
                          )}
                          <span>{pq.playerResults.length} players</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {inSubmissionContext ? (
                            <button
                              onClick={() => handoffPastToSubmission(pq)}
                              disabled={savingPastId === pq.roundId}
                              className="btn-primary text-xs px-3 py-1"
                            >
                              {savingPastId === pq.roundId ? "Loading..." : "Use in this league"}
                            </button>
                          ) : (
                            <button
                              onClick={() => savePastToBank(pq)}
                              disabled={savingPastId === pq.roundId}
                              className="text-xs px-2 py-1 rounded bg-[#1e3a5f] text-[#a0a0b8] hover:text-white transition-colors"
                            >
                              {savingPastId === pq.roundId ? "Saving..." : "Save to Bank"}
                            </button>
                          )}
                          <button
                            onClick={() => setExpandedPastId(isExpanded ? null : pq.roundId)}
                            className="text-xs px-2 py-1 rounded bg-[#1e3a5f] text-[#a0a0b8] hover:text-white transition-colors"
                          >
                            {isExpanded ? "Hide Answers" : "Player Answers"}
                          </button>
                        </div>
                      </div>

                      {/* Expanded player answers */}
                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-[#1e3a5f] space-y-2">
                          {[...pq.playerResults]
                            .sort((a, b) => (a.placement || 999) - (b.placement || 999))
                            .map((pr, i) => (
                              <div
                                key={i}
                                className={`rounded-lg p-2 border text-xs ${
                                  pr.isAbsent
                                    ? "border-gray-500/30 bg-gray-500/5"
                                    : pr.isCorrect
                                      ? "border-emerald-500/30 bg-emerald-500/5"
                                      : "border-red-500/30 bg-red-500/5"
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <Avatar src={pr.avatarUrl} name={pr.name} size="sm" />
                                    <span className="text-white font-medium">{pr.name}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`font-bold ${
                                        pr.pointsWon > 0
                                          ? "text-emerald-400"
                                          : pr.pointsWon < 0
                                            ? "text-red-400"
                                            : "text-[#666680]"
                                      }`}
                                    >
                                      {pr.pointsWon > 0 ? "+" : ""}{pr.pointsWon}
                                    </span>
                                    {pr.isAbsent ? (
                                      <span className="text-gray-400">Absent</span>
                                    ) : pr.isCorrect ? (
                                      <span className="text-emerald-400">&#10003;</span>
                                    ) : (
                                      <span className="text-red-400">&#10007;</span>
                                    )}
                                  </div>
                                </div>
                                {!pr.isAbsent && (
                                  <p className="text-[#a0a0b8] mt-1 truncate">
                                    {pq.question.answerFormat === "multiple_choice" && pr.selectedOption
                                      ? `${pr.selectedOption}. ${getOptionText(pq.question, pr.selectedOption)}`
                                      : pr.freeTextAnswer || "(no answer)"}
                                    {pr.betAmount != null && (
                                      <span className="text-[#666680] ml-2">Bet: {pr.betAmount}</span>
                                    )}
                                    {pr.fastestLap && (
                                      <span className="text-purple-400 ml-1">Top winning wager</span>
                                    )}
                                  </p>
                                )}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

    </div>
  );
}
