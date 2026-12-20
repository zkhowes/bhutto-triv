"use client";

import { useState } from "react";
import { MIN_PLAYERS_FOR_FLAG } from "@/lib/constants";
import InfoTooltip from "@/components/ui/InfoTooltip";
import Sheet from "@/components/ui/Sheet";

interface ThrowFlagButtonProps {
  roundId: string;
  myPlayerId: string;
  atBatPlayerId: string | null;
  flagUsed: boolean;
  flagWindowOpen: boolean;
  activePlayerCount: number;
  hasFlagReview: boolean;
  myPoints: number;
  actAsPlayerId: string | null;
  onFlagThrown: () => void;
  /** Just the flag, for placing next to the answer. */
  iconOnly?: boolean;
}

export default function ThrowFlagButton({
  roundId,
  myPlayerId,
  atBatPlayerId,
  flagUsed,
  flagWindowOpen,
  activePlayerCount,
  hasFlagReview,
  myPoints,
  actAsPlayerId,
  onFlagThrown,
  iconOnly = false,
}: ThrowFlagButtonProps) {
  const [expanded, setExpanded] = useState(false);
  const [objection, setObjection] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Don't show if ineligible
  if (flagUsed) return null;
  if (!flagWindowOpen) return null;
  if (myPlayerId === atBatPlayerId) return null;
  if (activePlayerCount < MIN_PLAYERS_FOR_FLAG) return null;
  if (hasFlagReview) return null;

  const penaltyAmount = Math.floor(myPoints * 0.5);

  const handleSubmit = async () => {
    if (!objection.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const actAsParam = actAsPlayerId ? `?actAs=${actAsPlayerId}` : "";
      const res = await fetch(`/api/rounds/${roundId}/flag${actAsParam}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaguePlayerId: myPlayerId, objection: objection.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to throw flag");
      }

      setExpanded(false);
      setObjection("");
      onFlagThrown();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to throw flag");
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => { if (submitting) return; setExpanded(false); setObjection(""); setError(null); };

  return (
    <>
      {iconOnly ? (
        <button type="button" onClick={() => setExpanded(true)} aria-label="Throw a flag" title="Throw a flag"
          className="grid place-items-center w-11 h-11 shrink-0 rounded-full border border-[#f59e0b4d] bg-[#f59e0b1a] hover:bg-[#f59e0b33] transition-colors">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="w-5 h-5 text-red-500">
            <path d="M4 2a1 1 0 0 1 1 1v1h11.586a1 1 0 0 1 .707 1.707L13.414 9.5l3.879 3.793A1 1 0 0 1 16.586 15H5v6a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1z" />
          </svg>
        </button>
      ) : (
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={() => setExpanded(true)}
            className="py-2 px-4 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 text-sm font-medium hover:bg-amber-500/20 transition-colors flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-red-500">
              <path d="M4 2a1 1 0 0 1 1 1v1h11.586a1 1 0 0 1 .707 1.707L13.414 9.5l3.879 3.793A1 1 0 0 1 16.586 15H5v6a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1z" />
            </svg>
            Throw a Flag
          </button>
          <InfoTooltip text="Challenge this round if you think the grading was wrong. Other players vote on your objection. If denied, you lose 50% of your points." />
        </div>
      )}

      {expanded && (
        <Sheet
          title="Throw a flag"
          onClose={close}
          footer={
            <div className="flex gap-2">
              <button onClick={close} disabled={submitting} className="btn-secondary">Cancel</button>
              <button onClick={handleSubmit} disabled={submitting || !objection.trim()} className="btn-primary flex-1">
                {submitting ? "Throwing..." : "Throw flag"}
              </button>
            </div>
          }
        >
          <p className="text-[var(--mist)] mb-3">
            The other players vote on your objection. If they deny it, you lose half your points
            {penaltyAmount > 0 && <> (<strong className="text-amber-300">{penaltyAmount}</strong>)</>}.
          </p>
          <textarea
            value={objection}
            onChange={(e) => setObjection(e.target.value.slice(0, 500))}
            placeholder="What was wrong with this round?"
            aria-label="Your objection"
            className="input-field resize-none"
            rows={4}
            data-initial-focus
            disabled={submitting}
          />
          <p className="mt-1 text-right text-sm text-[var(--haze)]">{objection.length}/500</p>
          {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
        </Sheet>
      )}
    </>
  );
}
