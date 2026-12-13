import Link from "next/link";
import ShareButton from "@/components/ui/ShareButton";

interface LeagueHeaderProps {
  leagueId: string;
  leagueName: string;
  shareType?: "league" | "game" | "round";
  shareEntityId?: string;
}

export default function LeagueHeader({
  leagueId,
  leagueName,
  shareType = "league",
  shareEntityId,
}: LeagueHeaderProps) {
  return (
    <div className="flex items-center justify-between mb-6">
      <div className="flex items-center gap-3">
        <Link href={`/leagues/${leagueId}`} className="hover:opacity-80 transition-opacity">
          <h1 className="text-2xl font-bold text-white">{leagueName}</h1>
        </Link>
        <Link
          href={`/leagues/${leagueId}/hall-of-fame`}
          className="px-3 py-1 rounded-md bg-[#ffd27f]/20 text-[#ffd27f] text-xs font-bold uppercase tracking-wider hover:bg-[#ffd27f]/30 transition-colors flex items-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M5 3h14l-1.5 5H6.5L5 3zm1.5 5v2a5.5 5.5 0 0 0 11 0V8h2v2a7.5 7.5 0 0 1-5.5 7.23V20H16v2H8v-2h2.5v-2.77A7.5 7.5 0 0 1 5 10V8h1.5z" />
          </svg>
          Hall of Fame
        </Link>
      </div>
      <ShareButton
        leagueId={leagueId}
        type={shareType}
        entityId={shareEntityId}
        title={leagueName}
      />
    </div>
  );
}
