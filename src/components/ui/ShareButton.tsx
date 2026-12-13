"use client";

import { useState } from "react";
import type { ShareType } from "@/lib/share-snapshot";

interface ShareButtonProps {
  leagueId: string;
  type: Exclude<ShareType, "invitation">;
  entityId?: string;
  title: string;
  label?: string;
  className?: string;
}

export default function ShareButton({
  leagueId,
  type,
  entityId,
  title,
  label,
  className = "text-[#b9b1d3] hover:text-white transition-colors p-2 rounded-lg hover:bg-[#3a3163]/50",
}: ShareButtonProps) {
  const [state, setState] = useState<"idle" | "loading" | "copied" | "error">("idle");

  const handleShare = async () => {
    setState("loading");
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leagueId, type, entityId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Could not create share link");

      if (navigator.share) {
        await navigator.share({ title, text: `Follow ${title} on Bhutto Wisdom`, url: data.url });
        setState("idle");
      } else {
        await navigator.clipboard.writeText(data.url);
        setState("copied");
        setTimeout(() => setState("idle"), 2500);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setState("idle");
        return;
      }
      setState("error");
      setTimeout(() => setState("idle"), 3000);
    }
  };

  const status = state === "loading" ? "Creating…" : state === "copied" ? "Copied!" : state === "error" ? "Try again" : label;

  return (
    <button
      type="button"
      onClick={handleShare}
      disabled={state === "loading"}
      className={`${className} disabled:opacity-50`}
      title={`Share ${type}`}
      aria-label={`Share ${type}`}
    >
      {status ? (
        <span className={`text-xs font-medium ${state === "error" ? "text-red-400" : state === "copied" ? "text-emerald-400" : ""}`}>
          {status}
        </span>
      ) : (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342A3 3 0 109 12c0-.482-.114-.938-.316-1.342m0 2.684 6.632 3.316m-6.632-6 6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684Zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368 2.684Z" />
        </svg>
      )}
    </button>
  );
}
