import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import Layout from "../components/Layout";
import MatchCard from "../components/MatchCard";
import CountUpValue from "../components/CountUpValue";
import InteractiveCard from "../components/InteractiveCard";
import TeamLogo from "../components/TeamLogo";
import { getMarketContract, MARKET_ADDRESS } from "../lib/contract";

const PSL_MAIN_LOGO_URL = "https://i.postimg.cc/L5ZMKyQd/PSL-Thumbnail-with-new-logo-600x338-(1).png";

const TEAM_LOGOS = [
  { name: "Lahore Qalandars", mark: "LQ", accent: "#ef4444", logoUrl: "https://i.postimg.cc/QCrrDQ2x/psl-lahore-qalandars-(1).png" },
  { name: "Hyderabad Kingsmen", mark: "HK", accent: "#39FF14", logoUrl: "https://i.postimg.cc/Wz4whCLJ/Hyderabad-Kingsmen-logo-1-(1).png" },
  { name: "Rawalpindi Pindiz", mark: "RP", accent: "#FF5F1F", logoUrl: "https://i.postimg.cc/NjbGxzWP/Rawalpindi-Pindiz-Logo-(1).png" },
  { name: "Islamabad United", mark: "IU", accent: "#f59e0b", logoUrl: "https://i.postimg.cc/dt151kJt/psl-islamabad-united-(1).png" },
  { name: "Karachi Kings", mark: "KK", accent: "#60a5fa", logoUrl: "https://i.postimg.cc/KvvHMpDF/psl-karachi-kings-(1).png" },
  { name: "Multan Sultans", mark: "MS", accent: "#06b6d4", logoUrl: "https://i.postimg.cc/y8fBRSZ0/psl-multan-sultan-(1).png" },
  { name: "Peshawar Zalmi", mark: "PZ", accent: "#eab308", logoUrl: "https://i.postimg.cc/Kjnx3qPG/psl-peshawar-zalmi-(1).png" },
  { name: "Quetta Gladiators", mark: "QG", accent: "#a855f7", logoUrl: "https://i.postimg.cc/k5147psM/psl-quetta-gladiators-(1).png" },
];

const COUNTDOWN_TARGET_UNIX = Math.floor(new Date("2026-03-26T20:00:00+05:00").getTime() / 1000);

const FALLBACK_OPENING_MATCH = {
  matchId: 0,
  teamA: "Lahore Qalandars",
  teamB: "Hyderabad Kingsmen",
  startUnix: COUNTDOWN_TARGET_UNIX,
  startTime: "2026-03-26T20:00:00+05:00",
  venue: "Gaddafi Stadium, Lahore",
};

function buildStandbyStreamStatus(overrides = {}) {
  return {
    mode: overrides.mode || "api",
    reason: overrides.reason || "synchronized_standby",
    status: overrides.status || "IDLE",
    activeMatchId: overrides.activeMatchId ?? null,
    apiConfigured: overrides.apiConfigured ?? true,
    pollMs: overrides.pollMs ?? 10000,
    apiBase: overrides.apiBase || process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000",
    endpoint: overrides.endpoint || "/matches/v1/live",
    upcomingState: overrides.upcomingState || { ...FALLBACK_OPENING_MATCH, status: "IDLE" },
    nextMatch: overrides.nextMatch || { ...FALLBACK_OPENING_MATCH },
  };
}

const STARLIGHT_PARTICLES = [
  { left: "3%", size: 3.2, duration: 18, delay: -2, opacity: 0.82, color: "rgba(255,255,255,0.98)" },
  { left: "6%", size: 2.1, duration: 24, delay: -10, opacity: 0.54, color: "rgba(214,221,230,0.92)" },
  { left: "10%", size: 2.8, duration: 19, delay: -5, opacity: 0.62, color: "rgba(255,95,31,0.32)" },
  { left: "14%", size: 2.4, duration: 23, delay: -13, opacity: 0.58, color: "rgba(255,255,255,0.94)" },
  { left: "18%", size: 3.4, duration: 20, delay: -3, opacity: 0.64, color: "rgba(255,255,255,0.96)" },
  { left: "22%", size: 2.2, duration: 27, delay: -15, opacity: 0.46, color: "rgba(57,255,20,0.3)" },
  { left: "26%", size: 2.9, duration: 21, delay: -1, opacity: 0.66, color: "rgba(255,255,255,0.95)" },
  { left: "30%", size: 1.9, duration: 29, delay: -8, opacity: 0.42, color: "rgba(214,221,230,0.82)" },
  { left: "34%", size: 3.1, duration: 18, delay: -11, opacity: 0.68, color: "rgba(255,255,255,0.98)" },
  { left: "38%", size: 2.5, duration: 24, delay: -6, opacity: 0.52, color: "rgba(255,95,31,0.28)" },
  { left: "42%", size: 3.3, duration: 19, delay: -14, opacity: 0.7, color: "rgba(255,255,255,0.98)" },
  { left: "46%", size: 1.8, duration: 30, delay: -4, opacity: 0.38, color: "rgba(255,255,255,0.8)" },
  { left: "50%", size: 2.7, duration: 20, delay: -9, opacity: 0.58, color: "rgba(57,255,20,0.28)" },
  { left: "54%", size: 2.3, duration: 26, delay: -7, opacity: 0.5, color: "rgba(255,255,255,0.9)" },
  { left: "58%", size: 3.2, duration: 18, delay: -15, opacity: 0.68, color: "rgba(255,255,255,0.98)" },
  { left: "62%", size: 2.1, duration: 24, delay: -2, opacity: 0.46, color: "rgba(214,221,230,0.88)" },
  { left: "66%", size: 3.0, duration: 21, delay: -12, opacity: 0.62, color: "rgba(255,95,31,0.24)" },
  { left: "70%", size: 2.5, duration: 23, delay: -5, opacity: 0.56, color: "rgba(255,255,255,0.94)" },
  { left: "74%", size: 3.4, duration: 17, delay: -13, opacity: 0.74, color: "rgba(255,255,255,0.99)" },
  { left: "78%", size: 1.9, duration: 28, delay: -4, opacity: 0.38, color: "rgba(57,255,20,0.24)" },
  { left: "82%", size: 2.8, duration: 22, delay: -16, opacity: 0.56, color: "rgba(255,255,255,0.92)" },
  { left: "86%", size: 2.2, duration: 25, delay: -1, opacity: 0.48, color: "rgba(214,221,230,0.86)" },
  { left: "90%", size: 3.1, duration: 19, delay: -10, opacity: 0.66, color: "rgba(255,255,255,0.97)" },
  { left: "94%", size: 2.4, duration: 27, delay: -8, opacity: 0.44, color: "rgba(255,95,31,0.22)" },
  { left: "98%", size: 2.8, duration: 20, delay: -6, opacity: 0.58, color: "rgba(255,255,255,0.94)" },
];

function splitCountdown(targetUnix) {
  const remaining = Math.max(0, targetUnix - Math.floor(Date.now() / 1000));
  return {
    days: Math.floor(remaining / 86400),
    hours: Math.floor((remaining % 86400) / 3600),
    minutes: Math.floor((remaining % 3600) / 60),
    seconds: remaining % 60,
  };
}

function formatPktDateTime(unixSeconds) {
  if (!Number.isFinite(Number(unixSeconds))) {
    return formatPktDateTime(COUNTDOWN_TARGET_UNIX);
  }

  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(Number(unixSeconds) * 1000));
}

function getDisplayPhase(liveMeta) {
  if (liveMeta?.status === "LIVE" && liveMeta?.phase === "live") return "live";
  if (liveMeta?.phase === "finished") return "finished";
  return "upcoming";
}

function normalizeOpeningMatch(matchLike) {
  if (!matchLike || typeof matchLike !== "object") {
    return { ...FALLBACK_OPENING_MATCH };
  }

  const startUnix = Number(matchLike.startUnix || 0);
  const startTime = matchLike.startTime || FALLBACK_OPENING_MATCH.startTime;

  return {
    ...FALLBACK_OPENING_MATCH,
    ...matchLike,
    startUnix: Number.isFinite(startUnix) && startUnix > 0
      ? startUnix
      : Math.floor(new Date(startTime).getTime() / 1000) || COUNTDOWN_TARGET_UNIX,
    startTime,
    venue: matchLike.venue || FALLBACK_OPENING_MATCH.venue,
    teamA: matchLike.teamA || FALLBACK_OPENING_MATCH.teamA,
    teamB: matchLike.teamB || FALLBACK_OPENING_MATCH.teamB,
  };
}

function formatBallBadge(ball, index) {
  if (!ball) return null;
  const token = ball.result === "DOT"
    ? "."
    : ball.result === "WICKET"
      ? "W"
      : ball.result === "SIX"
        ? "6"
        : String(ball.runs ?? ball.result ?? "-");

  return (
    <span key={`${ball.id || ball.timestamp || index}-${index}`} className="ball-pill">
      {token}
    </span>
  );
}

function LiveHandoffBanner({ handoff }) {
  if (!handoff) return null;

  const isLive = handoff.mode === "LIVE";
  return (
    <div className={`handoff-banner ${isLive ? "handoff-live" : "handoff-idle"}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/70">
        {isLive ? "Broadcast Mode Engaged" : "Broadcast Desk Reset"}
      </p>
      <h3 className="mt-2 font-display text-xl font-bold text-white">
        {isLive ? "Verified match stream is live" : "Live stadium feed returned to pre-match"}
      </h3>
      <p className="mt-2 text-sm leading-5 text-white/80">
        {handoff.summary}
      </p>
    </div>
  );
}

function CompactLiveProofTicker({ liveState, streamStatus, openingMatch }) {
  const isLive = streamStatus?.status === "LIVE" && liveState?.state?.status === "LIVE";
  const feed = isLive ? [...(liveState?.state?.impactFeed || [])].reverse().slice(0, 4) : [];
  const recentBalls = isLive ? (liveState?.state?.lastSixBalls || []).slice(-6) : [];
  const activeMatchId = liveState?.match?.matchId;
  const nextMatch = streamStatus?.upcomingState || streamStatus?.nextMatch || openingMatch;

  return (
    <section className="section-shell soft-panel cinematic-panel broadcast-accent state-sensitive overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#39FF14]">Impact Event Stream</p>
          <h2 className="mt-3 font-display text-xl font-bold text-white">
            {isLive ? `${liveState.match.teamA} vs ${liveState.match.teamB}` : "Impact stream ready for first ball"}
          </h2>
        </div>
        <span className={`stream-pill inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] ${isLive ? "border-[#39FF14]/55 bg-[#39FF14]/10 text-[#39FF14]" : "border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14]"}`}>
          {isLive ? "LIVE BROADCAST" : "SYSTEM READY"}
        </span>
      </div>

      {isLive ? (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="ticker-stat">
              <p className="ticker-label">Score</p>
              <p className="ticker-value">{liveState?.state?.scoreLine || "0/0 (0.0)"}</p>
            </div>
            <div className="ticker-stat">
              <p className="ticker-label">Last Ball</p>
              <p className="ticker-value">{liveState?.state?.lastBall?.result || "-"}</p>
            </div>
            <div className="ticker-stat">
              <p className="ticker-label">Source</p>
              <p className="ticker-value">Cricbuzz V1</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {recentBalls.length > 0 ? recentBalls.map(formatBallBadge) : <p className="text-sm text-mauve-300">Waiting for tracked deliveries.</p>}
          </div>

          <div className="mt-4 space-y-2">
            {feed.length > 0 ? feed.map((event, index) => (
              <div key={`${event.timestamp || 0}-${index}`} className="ticker-row">
                <div>
                  <p className="text-sm font-semibold text-white">{event.headline || `${event.signal} verified`}</p>
                  <p className="mt-1 text-xs text-mauve-300">{event.detail || "Verified event received from the automated data layer."}</p>
                </div>
                <span className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${event.verified ? "text-[#39FF14]" : "text-[#FFB39A]"}`}>
                  {event.verified ? "Verified" : "Detected"}
                </span>
              </div>
            )) : (
              <div className="ticker-row">
                <p className="text-sm text-mauve-300">Live score is active. Waiting for the next six or wicket to enter the proof lane.</p>
              </div>
            )}
          </div>

          <Link
            href={activeMatchId !== undefined ? `/match/${activeMatchId}` : "/"}
            className="mt-4 inline-flex items-center justify-center rounded-full border border-[#39FF14]/55 bg-[#39FF14]/10 px-4 py-2 text-sm font-semibold text-[#39FF14] transition-all hover:-translate-y-0.5 hover:bg-[#39FF14] hover:text-black"
          >
            Open live match room
          </Link>
        </>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="ticker-stat">
              <p className="ticker-label">Next Match</p>
              <p className="ticker-value text-base">{nextMatch?.teamA} vs {nextMatch?.teamB}</p>
            </div>
            <div className="ticker-stat">
              <p className="ticker-label">Venue</p>
              <p className="ticker-value text-base">{nextMatch?.venue || openingMatch.venue}</p>
            </div>
          </div>
        </>
      )}

      <p className="mt-4 text-[11px] tracking-[0.16em] text-mauve-500">
        ✓ Verified via Stadium Feed Integrity Layer
      </p>
    </section>
  );
}

function CountdownPanel({ streamStatus, openingMatch }) {
  const [countdown, setCountdown] = useState(null);
  const isLive = streamStatus?.status === "LIVE";
  const targetUnix = Number(streamStatus?.upcomingState?.startUnix || streamStatus?.nextMatch?.startUnix || openingMatch?.startUnix || COUNTDOWN_TARGET_UNIX);

  useEffect(() => {
    setCountdown(splitCountdown(targetUnix));
    const timer = setInterval(() => setCountdown(splitCountdown(targetUnix)), 1000);
    return () => clearInterval(timer);
  }, [targetUnix]);

  const metrics = [
    { label: "Days", value: countdown ? String(countdown.days).padStart(2, "0") : "--" },
    { label: "Hours", value: countdown ? String(countdown.hours).padStart(2, "0") : "--" },
    { label: "Minutes", value: countdown ? String(countdown.minutes).padStart(2, "0") : "--" },
    { label: "Seconds", value: countdown ? String(countdown.seconds).padStart(2, "0") : "--" },
  ];

  return (
    <div className={`cinematic-panel broadcast-accent state-sensitive relative overflow-hidden rounded-[32px] border bg-[#111315] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.42),0_0_28px_rgba(255,95,31,0.18)] ${isLive ? "border-[#39FF14]/35" : "border-[#FF5F1F]/35"}`}>
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_left,rgba(255,95,31,0.18),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(57,255,20,0.12),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0))]" />
      <div className="broadcast-grid absolute inset-0 opacity-60" />
      <div className="relative z-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="brand-logo-shell rounded-2xl p-1.5">
                <TeamLogo
                  url={PSL_MAIN_LOGO_URL}
                  mark="PSL"
                  accent="#39FF14"
                  glowColor="rgba(57, 255, 20, 0.4)"
                  alt="PSL 11 logo"
                  size={58}
                  priority
                />
              </div>
              <p className="text-xs uppercase tracking-[0.3em] text-[#39FF14]">PSL 11 Broadcast Desk</p>
            </div>
            <h3 className="mt-3 font-display text-4xl font-bold text-white">Opening Night: {openingMatch.teamA} vs {openingMatch.teamB}</h3>
          </div>
          <span className={`stream-pill inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] ${isLive ? "border-[#39FF14]/55 bg-[#39FF14]/10 text-[#39FF14]" : "border-[#FF5F1F]/55 bg-[#FF5F1F]/10 text-[#FF5F1F]"}`}>
            {isLive ? "Live" : "Upcoming"}
          </span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="soft-panel rounded-[22px] border border-white/8 p-4 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">{metric.label}</p>
              <p className="mt-2 font-display text-4xl font-bold text-white">{metric.value}</p>
            </div>
          ))}
        </div>

        <div className="state-sensitive soft-panel mt-6 rounded-[24px] border border-white/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-mauve-500">Verified Match Stream</p>
              <div className="mt-1 flex items-center gap-2.5">
                <span className="signal-dot" aria-hidden="true" />
                <p className="text-lg font-semibold text-white">{streamStatus?.status === "LIVE" ? "FEED STABLE" : "AWAITING OPENER"}</p>
              </div>
            </div>
            <div className="text-sm text-mauve-300">{formatPktDateTime(openingMatch.startUnix)} PKT</div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TEAM_LOGOS.map((team) => (
            <div key={team.name} className="soft-panel rounded-[22px] border border-white/10 p-3 text-center">
              <TeamLogo
                url={team.logoUrl}
                mark={team.mark}
                accent={team.accent}
                alt={`${team.name} logo`}
                size={56}
                className="mx-auto"
              />
              <p className="mt-2 text-xs text-mauve-200">{team.name}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [matches,    setMatches]    = useState([]);
  const [poolCounts, setPoolCounts] = useState({});
  const [liveMap, setLiveMap] = useState({});
  const [oracleSchedule, setOracleSchedule] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [warning,    setWarning]    = useState(null);
  const [streamStatus, setStreamStatus] = useState(() => buildStandbyStreamStatus());
  const [activeLiveState, setActiveLiveState] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [matchesExpanded, setMatchesExpanded] = useState(false);
  const [handoff, setHandoff] = useState(null);
  const [showStarlight, setShowStarlight] = useState(true);
  const previousStreamStatusRef = useRef(null);
  const streamStatusRef = useRef(null);
  const wsSequenceRef = useRef({ schedule: -1, status: -1, match: -1 });

  useEffect(() => {
    streamStatusRef.current = streamStatus;
  }, [streamStatus]);

  useEffect(() => {
    function handleScroll() {
      const threshold = typeof window !== "undefined" ? window.innerHeight * 0.92 : 0;
      setShowStarlight(window.scrollY <= threshold);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  useEffect(() => {
    loadMatches();
    bootstrapLiveSchedule();
    const cleanupWs = connectLiveSocket();
    return () => {
      if (typeof cleanupWs === "function") cleanupWs();
    };
  }, []);

  async function loadMatches() {
    const rpc = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";

    if (!MARKET_ADDRESS) {
      setMatches([]);
      setPoolCounts({});
      setWarning("On-chain contract not configured. Set NEXT_PUBLIC_MARKET_ADDRESS in frontend/.env.local to load deployed matches.");
      setLoading(false);
      return;
    }

    try {
      const provider = new ethers.JsonRpcProvider(rpc);
      const contract = getMarketContract(provider);

      // Parallel: fetch both counts in one round-trip
      const [matchCountBig, poolCountBig] = await Promise.all([
        contract.matchCount(),
        contract.poolCount(),
      ]);
      const matchCount = Number(matchCountBig);
      const poolCount  = Number(poolCountBig);

      // Parallel: fetch all matches and all pools simultaneously
      const [matchResults, poolResults] = await Promise.all([
        Promise.all(Array.from({ length: matchCount }, (_, i) => contract.getMatch(i))),
        Promise.all(Array.from({ length: poolCount  }, (_, i) => contract.getPool(i))),
      ]);

      const items = matchResults.map((data, i) => ({ id: i, data }));

      const counts = {};
      poolResults.forEach(pool => {
        const mid = Number(pool.matchId);
        counts[mid] = (counts[mid] || 0) + 1;
      });

      setMatches(items);
      setPoolCounts(counts);
      setWarning(null);
    } catch (e) {
      setMatches([]);
      setPoolCounts({});
      setWarning(`Could not read WireFluid contracts from ${rpc}. Check NEXT_PUBLIC_RPC_URL and NEXT_PUBLIC_MARKET_ADDRESS in frontend/.env.local.`);
      setError(null);
    } finally {
      setLoading(false);
    }
  }

  function applyLiveMatches(matchesList) {
    const mapped = {};
    for (const item of matchesList) {
      mapped[Number(item.matchId)] = item;
    }

    setLiveMap(mapped);
    setOracleSchedule(matchesList);
  }

  async function loadActiveMatchState(activeMatchId) {
    if (activeMatchId === null || activeMatchId === undefined) {
      setActiveLiveState(null);
      return;
    }

    try {
      const oracleBase = process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000";
      const res = await fetch(`${oracleBase}/live/state/${activeMatchId}`);
      if (!res.ok) {
        setActiveLiveState(null);
        return;
      }

      const data = await res.json();
      setActiveLiveState(data);
    } catch {
      setActiveLiveState(null);
    }
  }

  function applyStreamStatus(nextStreamStatus) {
    const normalizedStatus = buildStandbyStreamStatus(nextStreamStatus || {});
    setStreamStatus(normalizedStatus);

    if (normalizedStatus.status === "LIVE" && normalizedStatus.activeMatchId !== null && normalizedStatus.activeMatchId !== undefined) {
      loadActiveMatchState(normalizedStatus.activeMatchId);
      return;
    }

    setActiveLiveState(null);
  }

  async function bootstrapLiveSchedule() {
    try {
      const oracleBase = process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000";
      const [scheduleRes, sourceRes] = await Promise.all([
        fetch(`${oracleBase}/live/schedule`),
        fetch(`${oracleBase}/live/source`),
      ]);
      if (scheduleRes.ok) {
        const data = await scheduleRes.json();
        const matchesList = Array.isArray(data.matches) ? data.matches : [];
        applyLiveMatches(matchesList);
      }
      if (sourceRes.ok) {
        const nextStreamStatus = await sourceRes.json();
        applyStreamStatus(nextStreamStatus);
      } else {
        applyStreamStatus(buildStandbyStreamStatus({ reason: "synchronized_standby" }));
      }
    } catch {
      applyStreamStatus(buildStandbyStreamStatus({ reason: "synchronized_standby" }));
    }
  }

  function connectLiveSocket() {
    const oracleHttp = process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000";
    const wsUrl = `${oracleHttp.replace(/^http/i, "ws")}/live/ws`;
    let socket = null;
    let closed = false;
    let reconnectTimer = null;
    let heartbeatTimer = null;
    const heartbeatTimeoutMs = 35000;

    function resetHeartbeat() {
      if (heartbeatTimer) clearTimeout(heartbeatTimer);
      heartbeatTimer = setTimeout(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.close();
        }
      }, heartbeatTimeoutMs);
    }

    function start() {
      wsSequenceRef.current = { schedule: -1, status: -1, match: -1 };
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (closed) {
          socket.close();
          return;
        }
        resetHeartbeat();
      };

      socket.onerror = () => {
        if (closed) return;
      };

      socket.onmessage = (evt) => {
        resetHeartbeat();
        try {
          const msg = JSON.parse(evt.data);
          const sequence = Number(msg?.data?.sequence ?? msg?.sequence);
          if (msg?.type === "schedule_snapshot" || msg?.type === "schedule_update") {
            if (Number.isFinite(sequence) && sequence <= wsSequenceRef.current.schedule) return;
            if (Number.isFinite(sequence)) wsSequenceRef.current.schedule = sequence;
            const matchesList = Array.isArray(msg?.data?.matches) ? msg.data.matches : [];
            applyLiveMatches(matchesList);
          }

          if (msg?.type === "stream_status") {
            if (Number.isFinite(sequence) && sequence <= wsSequenceRef.current.status) return;
            if (Number.isFinite(sequence)) wsSequenceRef.current.status = sequence;
            applyStreamStatus(msg.data || buildStandbyStreamStatus());
          }

          if (msg?.type === "match_update" && msg?.data?.match) {
            if (Number.isFinite(sequence) && sequence <= wsSequenceRef.current.match) return;
            if (Number.isFinite(sequence)) wsSequenceRef.current.match = sequence;
            const updated = msg.data.match;
            setLiveMap((prev) => ({ ...prev, [Number(updated.matchId)]: { ...prev[Number(updated.matchId)], ...updated, scoreLine: msg?.data?.state?.scoreLine, phase: msg?.data?.state?.phase, lastBall: msg?.data?.state?.lastBall } }));

            const activeMatchId = Number(streamStatusRef.current?.activeMatchId);
            if (msg?.data?.state?.status === "LIVE" && (!Number.isFinite(activeMatchId) || activeMatchId === Number(updated.matchId))) {
              setActiveLiveState(msg.data);
            }
          }
        } catch {
          // Ignore malformed websocket messages.
        }
      };

      socket.onclose = () => {
        if (heartbeatTimer) clearTimeout(heartbeatTimer);
        if (closed) return;
        reconnectTimer = setTimeout(start, 1500);
      };
    }

    start();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeatTimer) clearTimeout(heartbeatTimer);
      if (socket) {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.addEventListener("open", () => socket.close(), { once: true });
        }
      }
    };
  }

  useEffect(() => {
    const previous = previousStreamStatusRef.current;
    const current = streamStatus?.status || null;

    if (previous && current && previous !== current) {
      const isLive = current === "LIVE";
      const liveMatch = activeLiveState?.match;
      const liveSummary = isLive
        ? (liveMatch
            ? `${liveMatch.teamA} vs ${liveMatch.teamB} is now running on the verified stadium feed.`
            : "A live innings has been confirmed and the homepage is switching into full broadcast mode.")
        : "No live innings are active, so the homepage has returned to the premium countdown desk.";

      setHandoff({
        mode: current,
        summary: liveSummary,
      });

      const timeoutId = setTimeout(() => setHandoff(null), 3200);
      previousStreamStatusRef.current = current;
      return () => clearTimeout(timeoutId);
    }

    previousStreamStatusRef.current = current;
    return undefined;
  }, [streamStatus?.status, activeLiveState?.match?.matchId]);

  const totalPools = Object.values(poolCounts).reduce((a, b) => a + b, 0);
  const liveCount  = oracleSchedule.filter((m) => m.phase === "live" && m.status === "LIVE").length;
  const heroLive = streamStatus?.status === "LIVE";
  const openingMatch = normalizeOpeningMatch(oracleSchedule[0] || streamStatus?.nextMatch || FALLBACK_OPENING_MATCH);
  const openingKickoffLabel = formatPktDateTime(openingMatch.startUnix);

  function isWaleeFeatured(matchLike) {
    const teamA = String(matchLike?.teamA || "").toLowerCase();
    const teamB = String(matchLike?.teamB || "").toLowerCase();
    return Boolean(matchLike?.featuredTeam)
      || matchLike?.styleVariant === "walee-franchise"
      || teamA === "rawalpindi pindiz"
      || teamB === "rawalpindi pindiz";
  }

  const displayedMatches = oracleSchedule.length > 0
    ? oracleSchedule.map((m) => ({
        id: Number(m.matchId),
        data: {
          teamA: m.teamA,
          teamB: m.teamB,
          venue: m.venue,
          kickoff: Number(m.startUnix || 0),
          status: m.phase === "live" ? 1 : m.phase === "finished" ? 2 : 0,
        },
        liveMeta: heroLive ? liveMap[Number(m.matchId)] || m : { ...m, status: "IDLE", scoreLine: null, phase: m.phase === "finished" ? "finished" : "upcoming" },
      }))
    : matches.map(({ id, data }) => ({ id, data, liveMeta: null }));

  const teamOptions = useMemo(
    () => Array.from(new Set(displayedMatches.flatMap(({ data }) => [data.teamA, data.teamB]))).sort((left, right) => left.localeCompare(right)),
    [displayedMatches]
  );

  useEffect(() => {
    if (selectedTeam !== "all" && !teamOptions.includes(selectedTeam)) {
      setSelectedTeam("all");
    }
  }, [selectedTeam, teamOptions]);

  useEffect(() => {
    if (heroLive) {
      setMatchesExpanded(true);
      return;
    }

    setMatchesExpanded(false);
  }, [heroLive, selectedTeam, selectedStatus]);

  const filteredMatches = displayedMatches.filter(({ data, liveMeta }) => {
    const phase = getDisplayPhase(liveMeta);
    const matchesTeam = selectedTeam === "all" || data.teamA === selectedTeam || data.teamB === selectedTeam;
    const matchesStatus = selectedStatus === "all" || phase === selectedStatus;
    return matchesTeam && matchesStatus;
  });

  const useCollapsedUpcomingList = !heroLive;
  const visibleMatches = useCollapsedUpcomingList && !matchesExpanded
    ? filteredMatches.slice(0, 2)
    : filteredMatches;

  const statusCounts = {
    all: displayedMatches.length,
    upcoming: displayedMatches.filter(({ liveMeta }) => getDisplayPhase(liveMeta) === "upcoming").length,
    live: displayedMatches.filter(({ liveMeta }) => getDisplayPhase(liveMeta) === "live").length,
    finished: displayedMatches.filter(({ liveMeta }) => getDisplayPhase(liveMeta) === "finished").length,
  };

  const broadcastSteps = [
    {
      step: "01",
      title: heroLive ? "Verified match stream engaged" : "Match presentation held on standby",
      detail: heroLive
        ? "A confirmed live innings has been published, so the broadcast view moves directly into the live score layer."
        : "The presentation remains locked to verified match integrity until live play begins.",
    },
    {
      step: "02",
      title: "WireFluid proofs reserved for impact moments",
      detail: "Only sixes and wickets escalate into the proof stream, keeping the on-chain layer focused and legible.",
    },
    {
      step: "03",
      title: "Funding stays attached to the fixture",
      detail: `There are currently ${totalPools} funding pools connected to the published match inventory and surfaced directly from contract reads.`,
    },
    {
      step: "04",
      title: "Fans move from ticketing to proof in one flow",
      detail: "Each match card routes directly into ticketing, funding, and explorer-verifiable proof states instead of splitting the experience across disconnected pages.",
    },
  ];

  const supporterActions = [
    {
      title: "Open the opening fixture",
      copy: `${openingMatch.teamA} vs ${openingMatch.teamB} anchors the desk with one destination for tickets, funding pools, and verified live moments once the feed goes active.`,
      href: displayedMatches[0] ? `/match/${displayedMatches[0].id}` : "/",
      cta: "Enter Live Arena",
      accent: "#FF5F1F",
    },
    {
      title: "Monitor the verified match stream",
      copy: heroLive
        ? "The stadium feed is active, and the homepage is following the official score layer in real time."
        : "The Data Integrity Layer is synchronized and ready for first ball.",
      href: "/leaderboard",
      cta: "View live standings",
      accent: "#39FF14",
    },
    {
      title: "Contribute to Impact",
      copy: "Funding campaigns remain attached to the same match objects fans are already following, so contributions are contextual instead of buried in a separate admin flow.",
      href: displayedMatches[0] ? `/match/${displayedMatches[0].id}#pools` : "/",
      cta: "Browse funding pools",
      accent: "#FF5F1F",
    },
  ];

  const outcomeCards = [
    {
      icon: "🎟️",
      title: "Anti-fraud ticketing",
      desc: "Each ticket remains verifiable on-chain, cutting fake-ticket risk while keeping entry simple for fans.",
    },
    {
      icon: "🏏",
      title: "Auditable grassroots funding",
      desc: "Funding pools stay tied to the fixture so campaign money remains visible in the same flow as the match itself.",
    },
    {
      icon: "🧾",
      title: "Visible proof trail",
      desc: "Moments, routing, and disbursements can all be traced without forcing fans into a separate admin-style experience.",
    },
  ];

  return (
    <Layout title="PSL Impact Platform — WireFluid">
      <div className={`starlight-wallpaper ${showStarlight ? "starlight-active" : "starlight-hidden"}`} aria-hidden="true">
        <div className="starlight-layer starlight-layer-one" />
        <div className="starlight-layer starlight-layer-two" />
        <div className="starlight-layer starlight-layer-three" />
        {STARLIGHT_PARTICLES.map((particle, index) => (
          <span
            key={`${particle.left}-${index}`}
            className="starlight-particle"
            style={{
              left: particle.left,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              opacity: particle.opacity,
              background: particle.color,
              animationDuration: `${particle.duration}s, ${Math.max(5.5, particle.duration * 0.42)}s`,
              animationDelay: `${particle.delay}s, ${particle.delay * 0.6}s`,
            }}
          />
        ))}
        {STARLIGHT_PARTICLES.filter((_, index) => index % 2 === 0).map((particle, index) => (
          <span
            key={`alt-${particle.left}-${index}`}
            className="starlight-particle starlight-particle-alt"
            style={{
              left: particle.left,
              width: `${Math.max(1.6, particle.size - 0.8)}px`,
              height: `${Math.max(1.6, particle.size - 0.8)}px`,
              opacity: Math.max(0.28, particle.opacity - 0.18),
              background: particle.color,
              animationDuration: `${particle.duration + 7}s, ${Math.max(6.2, particle.duration * 0.48)}s`,
              animationDelay: `${particle.delay - 4}s, ${(particle.delay - 4) * 0.55}s`,
              marginLeft: "1.5vw",
            }}
          />
        ))}
      </div>
      <div className={`state-shell relative z-10 dense-grid xl:grid-cols-[1.45fr_0.95fr] ${heroLive ? "stream-live" : "stream-idle"}`}>
        <LiveHandoffBanner handoff={handoff} />
        <section className="dashboard-stack reveal">
          <div className="dense-grid lg:grid-cols-[1.25fr_0.95fr]">
            <CountdownPanel streamStatus={streamStatus} openingMatch={openingMatch} />

            <div className="dashboard-stack">
              <section className="section-shell soft-panel cinematic-panel broadcast-accent state-sensitive text-center lg:text-left">
                <div
                  className={`stream-pill smooth-enter relative z-10 mb-3 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] ${heroLive ? "border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14]" : "border-[#FF5F1F]/45 bg-[#FF5F1F]/10 text-[#FF5F1F]"}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${heroLive ? "bg-[#39FF14] animate-pulse-slow" : "bg-[#FF5F1F]"}`} />
                  {heroLive ? "Live" : "Upcoming"}
                </div>
                <h1 className="smooth-enter hero-glow relative z-10 mb-3 font-display text-2xl sm:text-[2.4rem] font-bold leading-tight tracking-tight text-white" style={{ animationDelay: "70ms" }}>
                  The definitive PSL 11 experience.
                  <br className="hidden xl:block" />
                  <span className="text-mauve-400">High-fidelity match data meets transparent grassroots funding.</span>
                </h1>
                <p className="smooth-enter relative z-10 max-w-2xl text-sm leading-6 text-mauve-300" style={{ animationDelay: "120ms" }}>
                  Premium match presentation, ticketing access, and verifiable impact infrastructure aligned in one broadcast-grade surface.
                </p>
              </section>

              <div className="dense-grid grid-cols-1 sm:grid-cols-3">
                {[
                  { label: heroLive ? "Live Matches" : "Upcoming Window", value: heroLive ? liveCount : "Opening Night" },
                  { label: "Funding Pools", value: totalPools },
                  { label: "Feed", value: heroLive ? "LIVE BROADCAST" : "SYSTEM READY" },
                ].map(({ label, value }) => (
                  <InteractiveCard key={label} className="metric-card soft-panel cinematic-panel broadcast-accent state-sensitive text-center py-3 smooth-enter">
                    <p className="stat-value">{typeof value === "number" ? <CountUpValue value={value} duration={950} /> : value}</p>
                    <p className="stat-label mt-1">{label}</p>
                  </InteractiveCard>
                ))}
              </div>

              <section className="section-shell soft-panel cinematic-panel state-sensitive">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-bold text-white">Why WireFluid</h2>
                  <span className="tag">Built for Global Scale</span>
                </div>
                <div className="dense-grid sm:grid-cols-3 text-sm">
                  <div className="soft-panel rounded-xl border border-mauve-800/40 p-3">
                    <p className="mb-1 text-white font-semibold">High-Speed, Low-Fee Actions</p>
                    <p className="text-mauve-400">Ticketing, routing, and funding actions stay quick and cost-conscious in live windows.</p>
                  </div>
                  <div className="soft-panel rounded-xl border border-mauve-800/40 p-3">
                    <p className="mb-1 text-white font-semibold">Real-Time Performance</p>
                    <p className="text-mauve-400">Fast reads and cleaner state updates keep the homepage responsive as match data changes.</p>
                  </div>
                  <div className="soft-panel rounded-xl border border-mauve-800/40 p-3">
                    <p className="mb-1 text-white font-semibold">On-Chain Integrated</p>
                    <p className="text-mauve-400">Verified actions and explorer-linked proofs stay one click away for supporters.</p>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <section className="section-shell soft-panel cinematic-panel state-sensitive">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-white">{heroLive ? "Upcoming & Live Matches" : "Upcoming Matches"}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`stream-pill rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] ${heroLive ? "border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14]" : "border-[#FF5F1F]/45 bg-[#FF5F1F]/10 text-[#FF5F1F]"}`}>
                  {heroLive ? "LIVE BROADCAST" : "SYSTEM READY"}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-mauve-300">
                  Showing {visibleMatches.length} of {filteredMatches.length}
                </span>
              </div>
            </div>

            <div className="mb-4 dense-grid lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
              <label className="filter-select-shell">
                <span className="filter-label">Team Filter</span>
                <select value={selectedTeam} onChange={(event) => setSelectedTeam(event.target.value)} className="filter-select">
                  <option value="all">All Teams</option>
                  {teamOptions.map((team) => (
                    <option key={team} value={team}>{team}</option>
                  ))}
                </select>
              </label>

              <div className="filter-chip-row">
                {[
                  { value: "all", label: "All" },
                  { value: "upcoming", label: "Upcoming" },
                  { value: "live", label: "Live" },
                  { value: "finished", label: "Finished" },
                ].map((option) => {
                  const active = selectedStatus === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSelectedStatus(option.value)}
                      className={`filter-chip ${active ? "filter-chip-active" : "filter-chip-idle"}`}
                    >
                      <span>{option.label}</span>
                      <span className="filter-chip-count">{statusCounts[option.value]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {loading && (
              <div className="dense-grid sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="card h-36 animate-pulse bg-mauve-900/20" />
                ))}
              </div>
            )}

            {error && <div className="card border-red-800/40 text-red-400 text-sm">{error}</div>}

            {warning && <div className="card border-amber-800/40 text-amber-300 text-sm">{warning}</div>}

            {!loading && !error && displayedMatches.length === 0 && (
              <div className="card py-10 text-center text-mauve-400">Schedule synchronization is in progress. The broadcast desk remains live-ready.</div>
            )}

            {!loading && !error && displayedMatches.length > 0 && filteredMatches.length === 0 && (
              <div className="card py-10 text-center text-mauve-400">No matches match the current filters.</div>
            )}

            {!loading && !error && filteredMatches.length > 2 && useCollapsedUpcomingList && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-mauve-500">Fixture Drawer</p>
                  <p className="mt-1 text-sm text-mauve-300">
                    Two upcoming fixtures stay on the desk by default. Open the drawer to review the full board.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMatchesExpanded((current) => !current)}
                  className="inline-flex items-center justify-center rounded-full border border-[#FF5F1F]/55 bg-[#FF5F1F]/10 px-4 py-2 text-sm font-semibold text-[#FF5F1F] transition-all hover:-translate-y-0.5 hover:bg-[#FF5F1F] hover:text-white"
                >
                  {matchesExpanded ? "Show fewer" : `Show all ${filteredMatches.length}`}
                </button>
              </div>
            )}

            <div className="dense-grid sm:grid-cols-2 xl:grid-cols-3">
              {visibleMatches.map(({ id, data, liveMeta }) => (
                <div
                  key={id}
                  className={isWaleeFeatured(liveMeta) ? "relative rounded-2xl p-[1.5px] bg-gradient-to-r from-[#FF5F1F] via-[#cc4d18] to-[#39FF14] shadow-[0_0_26px_rgba(255,95,31,0.32)]" : ""}
                >
                  {isWaleeFeatured(liveMeta) && (
                    <div className="absolute -top-2 left-3 z-10 rounded-full border border-[#39FF14]/80 bg-black px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#FF5F1F] shadow-[0_0_10px_rgba(57,255,20,0.4)]">
                      FEATURED FRANCHISE
                    </div>
                  )}
                  <div className={isWaleeFeatured(liveMeta) ? "rounded-2xl bg-black/70" : ""}>
                    <MatchCard
                      matchId={id}
                      matchData={data}
                      poolCount={poolCounts[id] || 0}
                      liveMeta={liveMeta}
                      globalStatus={heroLive ? "LIVE" : "IDLE"}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </section>

        <aside className="dashboard-rail reveal">
          <CompactLiveProofTicker liveState={activeLiveState} streamStatus={streamStatus} openingMatch={openingMatch} />

          <section className="section-shell soft-panel cinematic-panel broadcast-accent state-sensitive overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[#39FF14]">SEASON OPENER PREVIEW</p>
                <h2 className="mt-3 font-display text-2xl font-bold text-white">
                  {openingMatch.teamA} vs {openingMatch.teamB}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-6 text-mauve-300">
                  Confirmed fixture logistics and live-system synchronization for Opening Night.
                </p>
              </div>
              <span className={`stream-pill inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] ${heroLive ? "border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14]" : "border-[#FF5F1F]/45 bg-[#FF5F1F]/10 text-[#FF5F1F]"}`}>
                {heroLive ? "Live Window" : "Awaiting Opener"}
              </span>
            </div>

            <div className="mt-5 dense-grid sm:grid-cols-3 xl:grid-cols-1">
              <div className="soft-panel rounded-[22px] border border-white/8 p-4">
                <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">Venue</p>
                <p className="mt-2 flex items-center gap-2 text-lg font-semibold text-white">
                  <span aria-hidden="true">📍</span>
                  <span>{openingMatch.venue}</span>
                </p>
              </div>
              <div className="soft-panel rounded-[22px] border border-white/8 p-4">
                <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">FIRST BALL</p>
                <p className="mt-2 text-lg font-semibold text-white">{openingKickoffLabel} PKT</p>
              </div>
              <div className="soft-panel rounded-[22px] border border-white/8 p-4">
                <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">Published Matches</p>
                <p className="mt-2 text-lg font-semibold text-white">{displayedMatches.length}</p>
              </div>
            </div>

            <div className="state-sensitive broadcast-accent mt-5 rounded-[24px] border border-white/10 bg-[linear-gradient(135deg,rgba(255,95,31,0.14),rgba(57,255,20,0.08))] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">System Status</p>
                  <div className="mt-1 flex items-center gap-2.5">
                    <span className="signal-dot" aria-hidden="true" />
                    <p className="text-lg font-semibold text-white">FEED STABLE</p>
                  </div>
                  <p className="mt-2 text-sm text-mauve-300">
                    {heroLive ? "Live scoreboard, proof routing, and funding context are synchronized." : "Synchronized standby remains active while the opener feed is pending."}
                  </p>
                </div>
                <Link
                  href={displayedMatches[0] ? `/match/${displayedMatches[0].id}` : "/"}
                  className="inline-flex items-center justify-center rounded-full border border-[#FF5F1F] bg-[#FF5F1F]/10 px-4 py-2 text-sm font-semibold text-[#FF5F1F] transition-all hover:-translate-y-0.5 hover:bg-[#FF5F1F] hover:text-white"
                >
                  EXPLORE MATCH ARENA
                </Link>
              </div>
            </div>
          </section>

          <section className="section-shell soft-panel cinematic-panel state-sensitive">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[#FF5F1F]">Verified Match Stream</p>
                <h2 className="mt-3 font-display text-xl font-bold text-white">Match loop</h2>
              </div>
              <span className="tag">100% Verified API Feed</span>
            </div>

            <div className="mt-5 space-y-2.5">
              {broadcastSteps.map((item) => (
                <div key={item.step} className="soft-panel rounded-[22px] border border-white/8 p-3.5">
                  <div className="flex items-start gap-4">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FF5F1F]/45 bg-[#FF5F1F]/10 text-sm font-bold text-[#FF5F1F]">
                      {item.step}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-5 text-mauve-300">{item.detail}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="section-shell soft-panel cinematic-panel state-sensitive">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[#39FF14]">Match Command Center</p>
              <h2 className="mt-3 font-display text-xl font-bold text-white">Complete Fan Engagement</h2>
            </div>
            <p className="max-w-2xl text-sm leading-5 text-mauve-300">
              Direct routes into matches, proof, tickets, and funding without forcing a long scroll.
            </p>
          </div>

          <div className="dense-grid">
            {supporterActions.map((item, index) => (
              <div
                key={item.title}
                className="soft-panel relative overflow-hidden rounded-[22px] border border-white/10 p-4"
                style={{ boxShadow: `0 18px 48px rgba(0,0,0,0.28), 0 0 0 1px ${item.accent}20 inset` }}
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px"
                  style={{ background: `linear-gradient(90deg, transparent, ${item.accent}, transparent)` }}
                />
                <p className="text-[11px] uppercase tracking-[0.24em] text-mauve-500">Lane {String(index + 1).padStart(2, "0")}</p>
                <h3 className="mt-2 font-display text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-5 text-mauve-300">{item.copy}</p>
                <Link
                  href={item.href}
                  className="mt-4 inline-flex items-center justify-center rounded-full border px-4 py-2 text-sm font-semibold transition-all hover:-translate-y-0.5"
                  style={{ borderColor: `${item.accent}99`, color: item.accent, background: `${item.accent}14` }}
                >
                  {item.cta}
                </Link>
              </div>
            ))}
          </div>
          </section>

          <section className="section-shell soft-panel cinematic-panel state-sensitive">
            <h2 className="mb-4 font-display text-xl font-bold text-white">Real-world outcomes</h2>
            <div className="dense-grid">
              {outcomeCards.map(({ icon, title, desc }) => (
                <div key={title} className="soft-panel rounded-[22px] border border-white/10 p-4">
                  <span className="mb-2 block text-2xl">{icon}</span>
                  <h3 className="font-display font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-5 text-mauve-400">{desc}</p>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </Layout>
  );
}
