import { useEffect, useRef, useState } from "react";
import InteractiveCard from "./InteractiveCard";
import TeamLogo from "./TeamLogo";
import { TEAM_LOGOS, PSL_MAIN_LOGO, getTeamBranding } from "../lib/teamBranding";

const SPIKE_LABEL = {
  SIX: "Boundary Surge",
  WICKET: "Wicket Swing",
};

const COUNTDOWN_TARGET_UNIX = Math.floor(new Date("2026-03-26T20:00:00+05:00").getTime() / 1000);

function useCountdown(targetUnix) {
  const [remaining, setRemaining] = useState(null);
  const frameRef = useRef(0);
  const lastSecondRef = useRef(-1);

  useEffect(() => {
    const tick = () => {
      const diffMs = Math.max(0, targetUnix * 1000 - Date.now());
      const nextSecond = Math.floor(diffMs / 1000);

      if (nextSecond !== lastSecondRef.current) {
        lastSecondRef.current = nextSecond;
        setRemaining(diffMs);
      }

      frameRef.current = window.requestAnimationFrame(tick);
    };

    const initial = Math.max(0, targetUnix * 1000 - Date.now());
    lastSecondRef.current = Math.floor(initial / 1000);
    setRemaining(initial);
    frameRef.current = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameRef.current);
  }, [targetUnix]);

  return remaining;
}

function splitCountdown(remainingMs) {
  if (remainingMs === null) {
    return { days: null, hours: null, minutes: null, seconds: null };
  }
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function CountdownCard() {
  const remaining = useCountdown(COUNTDOWN_TARGET_UNIX);
  const parts = splitCountdown(remaining);
  const metrics = [
    { label: "Days", value: parts.days === null ? "--" : String(parts.days).padStart(2, "0") },
    { label: "Hours", value: parts.hours === null ? "--" : String(parts.hours).padStart(2, "0") },
    { label: "Minutes", value: parts.minutes === null ? "--" : String(parts.minutes).padStart(2, "0") },
    { label: "Seconds", value: parts.seconds === null ? "--" : String(parts.seconds).padStart(2, "0") },
  ];

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-[#FF5F1F]/35 bg-[#111315] p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.42),0_0_24px_rgba(255,95,31,0.18)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,95,31,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(57,255,20,0.12),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0))]" />
      <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#39FF14]/70 to-transparent" />
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <TeamLogo url={PSL_MAIN_LOGO} mark="PSL" accent="rgba(57, 255, 20, 0.4)" glowColor="rgba(57, 255, 20, 0.4)" alt="PSL logo" size={50} rounded="xl" padding={4} />
              <p className="text-[11px] uppercase tracking-[0.32em] text-[#39FF14]">Broadcast Mode</p>
            </div>
            <h3 className="mt-3 font-display text-[2.1rem] font-bold leading-none text-white">PSL 11 Countdown Desk</h3>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#cbbdc8]">
              Opening Night: Lahore Qalandars vs Hyderabad Kingsmen. The tracker stays dormant until Sportmonks publishes a real live innings.
            </p>
          </div>
          <span className="inline-flex rounded-full border border-[#FF5F1F]/55 bg-[#FF5F1F]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#FF5F1F]">
            Upcoming
          </span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="rounded-[22px] border border-white/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.01))] p-4 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#8e9298]">{metric.label}</p>
              <p className="mt-2 font-display text-4xl font-bold text-white">{metric.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-[24px] border border-white/8 bg-black/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#8e9298]">Match Window</p>
              <p className="mt-1 text-lg font-semibold text-white">March 26, 2026 · 8:00 PM PKT</p>
            </div>
            <div className="rounded-full border border-[#39FF14]/35 bg-[#39FF14]/8 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#39FF14]">
              Oracle Standing By
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TEAM_LOGOS.map((team) => (
            <div key={team.name} className="rounded-[22px] border border-white/8 bg-black/25 p-3 text-center backdrop-blur-sm">
              <TeamLogo url={team.logo} mark={team.mark} accent={team.accent} alt={`${team.name} logo`} size={48} className="mx-auto" padding={5} />
              <p className="mt-3 text-xs leading-5 text-[#d7ccd5]">{team.name}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function LiveMatchTracker({ liveState }) {
  const [flash, setFlash] = useState(false);

  const state = liveState?.state || null;
  const match = liveState?.match || null;
  const hasLivePayload = Boolean(state && match);
  const isIdle = !hasLivePayload || state.status === "IDLE";
  const spikes = state?.momentumSpikes || [];
  const recentBalls = state?.recentBalls || [];
  const lastSixBalls = state?.lastSixBalls || recentBalls.slice(-6);
  const impactFeed = state?.impactFeed || [];
  const teamABranding = getTeamBranding(match?.teamA);
  const teamBBranding = getTeamBranding(match?.teamB);
  const isWaleeFeatured = match?.styleVariant === "walee-franchise" || Boolean(match?.featuredTeam);
  const isPindizMatch = [match?.teamA, match?.teamB].some(
    (team) => String(team || "").toLowerCase() === "rawalpindi pindiz"
  );
  const isReallyLive = state?.phase === "live" && state?.source === "api" && state?.status === "LIVE";

  useEffect(() => {
    if (!isReallyLive) {
      setFlash(false);
      return;
    }

    const token = String(state?.lastBall?.result || "").toUpperCase();
    if (token !== "SIX" && token !== "WICKET") return;

    setFlash(true);
    const timeoutId = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(timeoutId);
  }, [isReallyLive, state?.lastBall?.id, state?.lastBall?.result]);

  if (isIdle || !isReallyLive) {
    return <CountdownCard />;
  }

  const scoreLine = state.scoreLine || `${state.score?.runs ?? 0}/${state.score?.wickets ?? 0}`;
  const cardClass = [
    "relative overflow-hidden rounded-[28px] border bg-[#111315] p-5 text-white transition-all duration-300",
    isWaleeFeatured || isPindizMatch
      ? "border-[#FF5F1F]/55 shadow-[0_24px_80px_rgba(0,0,0,0.45),0_0_30px_rgba(255,95,31,0.18)]"
      : "border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.35)]",
    flash ? "ring-2 ring-[#39FF14] shadow-[0_0_34px_rgba(57,255,20,0.26)]" : "",
  ].join(" ");

  return (
    <section className={cardClass} style={flash ? { animation: "tracker-shake 0.4s ease-in-out 3" } : undefined}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,95,31,0.18),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(57,255,20,0.12),transparent_26%),linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0))]" />
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.32em] text-[#39FF14]">Live Match Engine</p>
            <div className="mt-3 flex items-center gap-2.5">
              {teamABranding ? <TeamLogo url={teamABranding.logo} mark={teamABranding.mark} accent={teamABranding.accent} alt={`${match.teamA} logo`} size={42} padding={4} /> : null}
              {teamBBranding ? <TeamLogo url={teamBBranding.logo} mark={teamBBranding.mark} accent={teamBBranding.accent} alt={`${match.teamB} logo`} size={42} padding={4} /> : null}
            </div>
            <h3 className="mt-3 font-display text-[1.95rem] font-bold leading-tight text-white">
              {match.teamA} vs {match.teamB}
            </h3>
            <p className="mt-2 text-sm text-[#cbbdc8]">Sportmonks drives the score. WireFluid verifies the biggest moments on-chain.</p>
            {(isWaleeFeatured || isPindizMatch) && (
              <span className="mt-3 inline-flex rounded-full border border-[#39FF14]/45 bg-[#39FF14]/8 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#39FF14]">
                Rawalpindi Pindiz Featured Window
              </span>
            )}
          </div>
          <span className="inline-flex rounded-full border border-[#39FF14]/50 bg-[#39FF14]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#39FF14]">
            Live
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <InteractiveCard className="rounded-[22px] border border-white/8 bg-black/25 py-4">
            <p className="stat-label text-[#8e9298]">Score</p>
            <p className="stat-value mt-2 text-3xl text-white">{scoreLine}</p>
          </InteractiveCard>
          <InteractiveCard className="rounded-[22px] border border-white/8 bg-black/25 py-4">
            <p className="stat-label text-[#8e9298]">Last Ball</p>
            <p className="stat-value mt-2 text-3xl text-white">{state.lastBall ? state.lastBall.result : "-"}</p>
          </InteractiveCard>
          <InteractiveCard className="rounded-[22px] border border-white/8 bg-black/25 py-4">
            <p className="stat-label text-[#8e9298]">Over</p>
            <p className="stat-value mt-2 text-3xl text-white">{state.overs || "0.0"}</p>
          </InteractiveCard>
        </div>

        <div className="mt-6 rounded-[24px] border border-white/8 bg-black/25 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#8e9298]">Recent Deliveries</p>
            <p className="text-xs text-[#cbbdc8]">Feed synced from Sportmonks</p>
          </div>
          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            {lastSixBalls.length === 0 ? (
              <p className="text-sm text-[#cbbdc8]">Waiting for the first tracked ball.</p>
            ) : (
              lastSixBalls.map((ball, idx) => (
                <span
                  key={`${ball.id || ball.timestamp || 0}-${idx}`}
                  className="inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-white/10 bg-[linear-gradient(180deg,rgba(255,95,31,0.14),rgba(255,255,255,0.03))] px-3 text-sm font-semibold text-white"
                >
                  {ball.result === "DOT" ? "." : ball.result === "WICKET" ? "W" : ball.runs}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-[24px] border border-white/8 bg-black/25 p-4">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#8e9298]">Momentum Triggers</p>
            {spikes.length === 0 ? (
              <p className="mt-3 text-sm text-[#cbbdc8]">No momentum spike has been confirmed yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {spikes.slice().reverse().map((spike, idx) => (
                  <div key={`${spike.timestamp}-${idx}`} className="rounded-[18px] border border-white/8 bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center justify-between gap-3 text-sm text-white">
                      <span>{spike.headline || SPIKE_LABEL[spike.eventType] || spike.eventType}</span>
                      <span className="text-[#FF5F1F]">{(Number(spike.multiplierBps) / 10000).toFixed(2)}x</span>
                    </div>
                    <p className="mt-1 text-xs text-[#cbbdc8]">Over {spike.over}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[24px] border border-white/8 bg-black/25 p-4">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#8e9298]">WireFluid Proof Feed</p>
            {impactFeed.length === 0 ? (
              <p className="mt-3 text-sm text-[#cbbdc8]">Waiting for a six or wicket to bridge into WireFluid proof.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {impactFeed.slice().reverse().map((event, idx) => (
                  <div key={`${event.timestamp || 0}-${idx}`} className="rounded-[18px] border border-white/8 bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm text-white">
                        {event.headline || `${event.signal} at ${event.over}`}
                      </p>
                      {event.txHash ? (
                        <a
                          href={`https://explorer.wirefluid.network/tx/${event.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs uppercase tracking-[0.2em] text-[#39FF14] hover:text-white"
                        >
                          Verifiable
                        </a>
                      ) : (
                        <span className="text-xs uppercase tracking-[0.2em] text-[#FF5F1F]">Pending</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#cbbdc8]">{event.detail || `${(Number(event.multiplierBps || 10000) / 10000).toFixed(2)}x momentum`}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes tracker-shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-2px); }
          75% { transform: translateX(2px); }
        }
      `}</style>
    </section>
  );
}