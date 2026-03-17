import Link from "next/link";
import { MATCH_STATUS } from "../lib/contract";
import InteractiveCard from "./InteractiveCard";
import { getTeamBranding } from "../lib/teamBranding";
import TeamLogo from "./TeamLogo";

const STATUS_STYLES = {
  Pending:   "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  Active:    "bg-green-900/40  text-green-300  border-green-700/40",
  Completed: "bg-mauve-900/40  text-mauve-400  border-mauve-700/40",
  Cancelled: "bg-red-900/40    text-red-400    border-red-700/40",
  Upcoming:  "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  Live:      "bg-green-900/40  text-green-300  border-green-700/40",
  Finished:  "bg-mauve-900/40  text-mauve-400  border-mauve-700/40",
};

function deriveStatusLabel(matchData, liveMeta) {
  if (liveMeta?.status === "LIVE" && liveMeta?.phase === "live") return "Live";
  if (liveMeta?.phase === "upcoming") return "Upcoming";
  if (liveMeta?.phase === "finished") return "Finished";
  return MATCH_STATUS[matchData.status] ?? "Unknown";
}

function formatCountdown(kickoffDate) {
  const diffMs = kickoffDate.getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "TBD kickoff";

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m to start`;
  if (hours > 0) return `${hours}h ${minutes}m to start`;
  return `${minutes}m to start`;
}

export default function MatchCard({ matchId, matchData, poolCount, liveMeta, globalStatus }) {
  const statusLabel = deriveStatusLabel(matchData, liveMeta);
  const teamABranding = getTeamBranding(matchData.teamA);
  const teamBBranding = getTeamBranding(matchData.teamB);
  const kickoffDate = liveMeta?.startUnix
    ? new Date(Number(liveMeta.startUnix) * 1000)
    : new Date(Number(matchData.kickoff || 0) * 1000);
  const isLive = globalStatus === "LIVE" && statusLabel === "Live";
  const secondaryMeta = isLive
    ? `Live score: ${liveMeta?.scoreLine || "TBD"}`
    : formatCountdown(kickoffDate);

  return (
    <InteractiveCard
      className="card soft-panel cinematic-panel state-sensitive hover:border-mauve-500/80 transition-all duration-300 hover:-translate-y-0.5 animate-slide-up"
      style={{ animationDelay: `${(Number(matchId) % 6) * 70}ms` }}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mauve-300/70 to-transparent opacity-70" />
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <span className={`stream-pill tag border ${STATUS_STYLES[statusLabel]}`}>
          {isLive ? "🔴 LIVE" : statusLabel}
        </span>
        <span className="text-xs text-mauve-500">
          {kickoffDate.toLocaleDateString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>

      <Link href={`/match/${matchId}`} className="block">
        <div className="mb-3 flex items-center gap-2.5">
          {teamABranding ? (
            <TeamLogo url={teamABranding.logo} mark={teamABranding.mark} accent={teamABranding.accent} alt={`${matchData.teamA} logo`} size={34} className="team-logo-chip" padding={4} />
          ) : null}
          {teamBBranding ? (
            <TeamLogo url={teamBBranding.logo} mark={teamBBranding.mark} accent={teamBBranding.accent} alt={`${matchData.teamB} logo`} size={34} className="team-logo-chip" padding={4} />
          ) : null}
        </div>
        <h2 className="mb-1 font-display text-lg sm:text-[1.35rem] font-bold tracking-tight text-white transition-colors hover:text-[#FF5F1F]">
          {matchData.teamA}
          <span className="text-mauve-500 font-normal mx-2 text-base">vs</span>
          {matchData.teamB}
        </h2>
      </Link>
      <p className="mb-2 text-sm text-mauve-400">📍 {matchData.venue}</p>
      <p className="mb-4 text-xs text-mauve-300">{secondaryMeta}</p>

      <div className="mb-4 grid grid-cols-[auto_1px_minmax(0,1fr)] items-center gap-3 text-sm">
        <div>
          <p className="stat-label">Funding Campaigns</p>
          <p className="stat-value text-lg">{poolCount ?? "—"}</p>
        </div>
        <div className="h-8 w-px bg-mauve-800" />
        <div className="flex-1">
          <p className="stat-label">Match State</p>
          <p className="text-mauve-300 text-sm">{isLive ? "Live scoreboard + WireFluid proof" : "Countdown and ticketing are active"}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Link
          href={`/match/${matchId}#pools`}
          className="inline-flex items-center justify-center rounded-full border border-[#39FF14] bg-transparent px-3.5 py-2 text-sm font-semibold text-[#39FF14] transition-all hover:-translate-y-0.5 hover:bg-[#39FF14] hover:text-black"
        >
          Contribute
        </Link>
        <Link
          href={`/match/${matchId}#tickets`}
          className="inline-flex items-center justify-center rounded-full border border-[#FF5F1F] bg-[#FF5F1F] px-3.5 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(255,95,31,0.28)] transition-all hover:-translate-y-0.5 hover:bg-[#ff722f]"
        >
          Tickets
        </Link>
      </div>
    </InteractiveCard>
  );
}
