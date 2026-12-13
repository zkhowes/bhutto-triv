import Link from "next/link";
import ShareButton from "@/components/ui/ShareButton";

interface LeagueHeaderProps {
  leagueId: string;
  leagueName: string;
  shareType?: "league" | "game" | "round";
  shareEntityId?: string;
}

export default function LeagueHeader({ leagueId, leagueName, shareType = "league", shareEntityId }: LeagueHeaderProps) {
  return (
    <header className="mb-6">
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-4xl leading-tight text-[var(--snow)]">
          <Link href={`/leagues/${leagueId}`}>{leagueName}</Link>
        </h1>
        <ShareButton leagueId={leagueId} type={shareType} entityId={shareEntityId} title={leagueName} />
      </div>
      <Link href={`/leagues/${leagueId}/hall-of-fame`}
        className="inline-flex items-center gap-2 mt-2 min-h-11 text-[var(--lamp)] hover:text-[var(--snow)]">
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3h14l-1.5 5H6.5L5 3zm1.5 5v2a5.5 5.5 0 0 0 11 0V8h2v2a7.5 7.5 0 0 1-5.5 7.23V20H16v2H8v-2h2.5v-2.77A7.5 7.5 0 0 1 5 10V8h1.5z" />
        </svg>
        Hall of Fame
      </Link>
    </header>
  );
}
