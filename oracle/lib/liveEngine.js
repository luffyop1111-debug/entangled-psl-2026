const { ethers } = require("ethers");
const { getContract } = require("./contract");

const OFFICIAL_2026_TEAMS = [
  "Rawalpindi Pindiz",
  "Hyderabad Kingsmen",
  "Islamabad United",
  "Karachi Kings",
  "Lahore Qalandars",
  "Multan Sultans",
  "Peshawar Zalmi",
  "Quetta Gladiators",
];

const FEATURED_TEAM = "Rawalpindi Pindiz";
const FEATURED_STYLE = "walee-franchise";
const OFFICIAL_TEAM_SET = new Set(OFFICIAL_2026_TEAMS.map((team) => team.toLowerCase()));
const MATCH_DURATION_MINUTES = 240;
const LIVE_API_POLL_MS = Number(process.env.LIVE_API_POLL_MS || 10000);
const UPCOMING_REFRESH_MS = Number(process.env.UPCOMING_REFRESH_MS || 5 * 60 * 1000);
const RECENT_REFRESH_MS = Number(process.env.RECENT_REFRESH_MS || 60 * 1000);
const REQUEST_TIMEOUT_MS = Number(process.env.CRICKET_API_TIMEOUT_MS || 12000);
const DEBUG = process.env.DEBUG === "true";
const MAX_PROOF_SPIKES_PER_MATCH = Number(process.env.MAX_ONCHAIN_SPIKES_PER_MATCH || 2);
const GAS_SAFETY_THRESHOLD_GWEI = Number(process.env.GAS_SAFETY_THRESHOLD_GWEI || 100);
const GAS_PRICE_TIMEOUT_MS = Number(process.env.GAS_PRICE_TIMEOUT_MS || 5000);
const SIGNAL_RETENTION_SECONDS = Number(process.env.SIGNAL_RETENTION_SECONDS || 6 * 60 * 60);
const DEFAULT_RATE_LIMIT_BACKOFF_MS = Number(process.env.DEFAULT_RATE_LIMIT_BACKOFF_MS || 60000);

const DEFAULT_CRICKET_API_BASE = "https://cricbuzz-cricket.p.rapidapi.com";
const DEFAULT_CRICKET_API_HOST = "cricbuzz-cricket.p.rapidapi.com";
const configuredApiBase = (process.env.CRICKET_API_URL || DEFAULT_CRICKET_API_BASE).replace(/\/$/, "");
const configuredApiHost = process.env.CRICKET_API_HOST || "";
const hasCricbuzzConfig = /cricbuzz-cricket\.p\.rapidapi\.com/i.test(configuredApiBase) || /cricbuzz-cricket\.p\.rapidapi\.com/i.test(configuredApiHost);
const CRICKET_API_BASE = hasCricbuzzConfig ? configuredApiBase : DEFAULT_CRICKET_API_BASE;
const CRICKET_API_HOST = hasCricbuzzConfig && configuredApiHost ? configuredApiHost : DEFAULT_CRICKET_API_HOST;
const CRICKET_API_KEY = hasCricbuzzConfig && process.env.CRICKET_API_KEY
  ? process.env.CRICKET_API_KEY
  : "b12eed660dmsh457d5c0d3bd9b09p18a99bjsna57816b6768a";

const PSL_SERIES_NAMES = [
  "pakistan super league",
  "pakistan super league 2026",
  "hbl pakistan super league",
  "hbl psl",
  "psl 2026",
];
const OPENER_FALLBACK_MATCH_ID = 0;
const SEASON_OPENER_START_ISO = "2026-03-26T20:00:00+05:00";
const SEASON_OPENER_SIGNATURE = "lahore qalandars|hyderabad kingsmen";
const MATCH_LIST_ENDPOINTS = {
  live: "/matches/v1/live",
  upcoming: "/matches/v1/upcoming",
  recent: "/matches/v1/recent",
};
const SCORECARD_ENDPOINT = (matchId) => `/mcenter/v1/${matchId}/scard`;
const COMMENTARY_ENDPOINT = (matchId) => `/mcenter/v1/${matchId}/comm`;

const TEAM_NAME_ALIASES = new Map([
  ["rawalpindi pindiz", "Rawalpindi Pindiz"],
  ["rawalpindi pindi z", "Rawalpindi Pindiz"],
  ["hyderabad kingsmen", "Hyderabad Kingsmen"],
  ["lahore qalandars", "Lahore Qalandars"],
  ["islamabad united", "Islamabad United"],
  ["karachi kings", "Karachi Kings"],
  ["multan sultans", "Multan Sultans"],
  ["peshawar zalmi", "Peshawar Zalmi"],
  ["quetta gladiators", "Quetta Gladiators"],
]);

const streamConfig = {
  mode: CRICKET_API_KEY ? "api" : "offline",
  reason: CRICKET_API_KEY ? "synchronized_standby" : "offline_no_api_key",
  status: "IDLE",
  activeMatchId: null,
};

const stateByMatchId = new Map();
const poolIdCache = new Map();
const providerToInternalMatchId = new Map();
const schedule = buildFallbackSchedule();
const scheduleById = new Map(schedule.map((match) => [Number(match.matchId), match]));

let streamTimer = null;
let engineRunning = false;
let emitProof = null;
let emitBroadcast = null;
let gasPriceProvider = null;
let scoutRefreshedAt = 0;
let recentRefreshedAt = 0;
let apiBackoffUntil = 0;

function debugLog(message) {
  if (DEBUG) console.log(message);
}

function buildFallbackSchedule() {
  const fixtures = [];
  const teams = [...OFFICIAL_2026_TEAMS];
  const venues = [
    "Gaddafi Stadium, Lahore",
    "Rawalpindi Cricket Stadium",
    "National Stadium Karachi",
    "Multan Cricket Stadium",
  ];
  const seasonStart = new Date(SEASON_OPENER_START_ISO).getTime();

  fixtures.push({
    matchId: 0,
    providerId: null,
    teamA: "Lahore Qalandars",
    teamB: "Hyderabad Kingsmen",
    teamAId: null,
    teamBId: null,
    venue: "Gaddafi Stadium, Lahore",
    stage: "Opening Night",
    startTime: SEASON_OPENER_START_ISO,
  });

  for (let index = 1; index < 40; index += 1) {
    const teamA = teams[index % teams.length];
    let teamB = teams[(index * 3 + 2) % teams.length];
    if (teamA === teamB) {
      teamB = teams[(index + 4) % teams.length];
    }

    const kickoff = new Date(seasonStart + index * 24 * 60 * 60 * 1000);
    kickoff.setHours(index % 6 === 0 ? 15 : 20, index % 6 === 0 ? 30 : 0, 0, 0);

    fixtures.push({
      matchId: index,
      providerId: null,
      teamA,
      teamB,
      teamAId: null,
      teamBId: null,
      venue: venues[index % venues.length],
      stage: "league",
      startTime: kickoff.toISOString(),
    });
  }

  const playoffKickoffs = [40, 41, 42, 43].map((offset) => new Date(seasonStart + offset * 24 * 60 * 60 * 1000));
  playoffKickoffs.forEach((kickoff) => kickoff.setHours(20, 0, 0, 0));

  fixtures.push(
    {
      matchId: 40,
      providerId: null,
      teamA: "TBD",
      teamB: "TBD",
      teamAId: null,
      teamBId: null,
      venue: "Gaddafi Stadium, Lahore",
      stage: "Qualifier 1",
      startTime: playoffKickoffs[0].toISOString(),
    },
    {
      matchId: 41,
      providerId: null,
      teamA: "TBD",
      teamB: "TBD",
      teamAId: null,
      teamBId: null,
      venue: "Rawalpindi Cricket Stadium",
      stage: "Eliminator 1",
      startTime: playoffKickoffs[1].toISOString(),
    },
    {
      matchId: 42,
      providerId: null,
      teamA: "TBD",
      teamB: "TBD",
      teamAId: null,
      teamBId: null,
      venue: "National Stadium Karachi",
      stage: "Eliminator 2",
      startTime: playoffKickoffs[2].toISOString(),
    },
    {
      matchId: 43,
      providerId: null,
      teamA: "TBD",
      teamB: "TBD",
      teamAId: null,
      teamBId: null,
      venue: "Gaddafi Stadium, Lahore",
      stage: "Final",
      startTime: playoffKickoffs[3].toISOString(),
    }
  );

  return fixtures;
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function getStartUnix(match) {
  return Math.floor(new Date(match.startTime).getTime() / 1000);
}

function getEndUnix(match) {
  return getStartUnix(match) + MATCH_DURATION_MINUTES * 60;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function canonicalizeTeamName(name) {
  const normalized = normalizeText(name);
  if (!normalized) return "";
  if (TEAM_NAME_ALIASES.has(normalized)) return TEAM_NAME_ALIASES.get(normalized);

  for (const official of OFFICIAL_2026_TEAMS) {
    const normalizedOfficial = normalizeText(official);
    if (normalized === normalizedOfficial) return official;
    if (normalizedOfficial.includes(normalized) || normalized.includes(normalizedOfficial)) return official;
  }

  return String(name || "").trim();
}

function isOfficialTeam(name) {
  return OFFICIAL_TEAM_SET.has(canonicalizeTeamName(name).toLowerCase());
}

function isFeaturedMatch(teamA, teamB) {
  const a = canonicalizeTeamName(teamA).toLowerCase();
  const b = canonicalizeTeamName(teamB).toLowerCase();
  return a === FEATURED_TEAM.toLowerCase() || b === FEATURED_TEAM.toLowerCase();
}

function normalizePhase(raw) {
  const value = normalizeText(raw);
  if (!value) return null;
  if (value.includes("upcoming") || value.includes("not started") || value === "preview") return "upcoming";
  if (value.includes("live") || value.includes("innings") || value.includes("in progress") || value.includes("stumps")) return "live";
  if (value.includes("complete") || value.includes("finished") || value.includes("result") || value.includes("won by") || value.includes("abandoned")) return "finished";
  return null;
}

function resolveSchedulePhase(match, atSec = nowSec()) {
  return atSec >= getEndUnix(match) ? "finished" : "upcoming";
}

function oversFromBalls(totalBalls) {
  const fullOvers = Math.floor(totalBalls / 6);
  const ball = totalBalls % 6;
  return `${fullOvers}.${ball}`;
}

function ballsFromOverText(overText) {
  const text = String(overText || "0.0");
  const [fullOvers, ball] = text.split(".").map((value) => Number(value));
  if (!Number.isFinite(fullOvers) || !Number.isFinite(ball)) return 0;
  return fullOvers * 6 + ball;
}

function toIsoString(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return new Date(value > 1e12 ? value : value * 1000).toISOString();
  }

  const raw = String(value).trim();
  if (/^\d+$/.test(raw)) {
    const numeric = Number(raw);
    return new Date(raw.length >= 13 ? numeric : numeric * 1000).toISOString();
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function matchSignature(teamA, teamB) {
  return [canonicalizeTeamName(teamA).toLowerCase(), canonicalizeTeamName(teamB).toLowerCase()].sort().join("|");
}

function isSeasonOpenerFixture(teamA, teamB) {
  return matchSignature(teamA, teamB) === SEASON_OPENER_SIGNATURE;
}

function isPslSeriesName(seriesName) {
  const normalized = normalizeText(seriesName);
  return PSL_SERIES_NAMES.some((candidate) => normalized.includes(candidate));
}

function initState(match) {
  if (stateByMatchId.has(match.matchId)) return stateByMatchId.get(match.matchId);

  const initial = {
    matchId: match.matchId,
    providerId: match.providerId || null,
    innings: 1,
    balls: 0,
    score: {
      runs: 0,
      wickets: 0,
    },
    target: null,
    firstInningsRuns: null,
    completed: false,
    winner: null,
    commentary: [],
    recentBalls: [],
    momentumSpikes: [],
    impactFeed: [],
    lastBall: null,
    seenBallIds: new Set(),
    seenBallTimestamps: new Map(),
    seenProofBallIds: new Set(),
    seenProofKeys: new Set(),
    seenProofKeyTimestamps: new Map(),
    submittingProofKeys: new Set(),
    seenCommentaryIds: new Set(),
    onChainSpikeCount: 0,
    lastProofTxHash: null,
    externalPhase: null,
    updatedAt: nowSec(),
  };

  stateByMatchId.set(match.matchId, initial);
  return initial;
}

function buildScoreLine(state) {
  return `${state.score.runs}/${state.score.wickets} (${oversFromBalls(state.balls)})`;
}

function pushImpact(state, payload) {
  state.impactFeed.push(payload);
  if (state.impactFeed.length > 20) state.impactFeed.shift();
}

function addMomentumSpike(state, signal, over) {
  const multiplierBps = signal === "SIX" ? 12500 : 14000;
  state.momentumSpikes.push({
    eventType: signal,
    multiplierBps,
    over,
    innings: state.innings,
    timestamp: nowSec(),
    headline: signal === "SIX" ? "Six Event Verified on WireFluid" : "Wicket Event Verified on WireFluid",
  });
  if (state.momentumSpikes.length > 25) state.momentumSpikes.shift();
  return multiplierBps;
}

function buildProofHeadline(signal, verified) {
  if (verified) {
    return signal === "SIX" ? "Six Event Verified on WireFluid" : "Wicket Event Verified on WireFluid";
  }
  return signal === "SIX" ? "Six Event Detected from Cricbuzz" : "Wicket Event Detected from Cricbuzz";
}

function buildProofDetail(signal, over, multiplierBps) {
  return `${signal} detected at over ${over} with ${(Number(multiplierBps) / 10000).toFixed(2)}x momentum.`;
}

function getGasPriceProvider() {
  if (!gasPriceProvider) {
    gasPriceProvider = new ethers.JsonRpcProvider(process.env.WIREFLUID_RPC_URL || "http://127.0.0.1:8545");
  }
  return gasPriceProvider;
}

async function getOpenPoolForMatch(matchId) {
  const contract = getContract(false);
  if (poolIdCache.has(matchId)) {
    const cachedPoolId = poolIdCache.get(matchId);
    try {
      const cachedPool = await contract.getPool(cachedPoolId);
      if (Number(cachedPool.matchId) === Number(matchId) && Number(cachedPool.status) === 0) {
        return cachedPoolId;
      }
    } catch {
      // Fall through to a full scan if the cached pool can no longer be read.
    }
    poolIdCache.delete(matchId);
  }

  const poolCount = Number(await contract.poolCount());
  for (let index = 0; index < poolCount; index += 1) {
    const pool = await contract.getPool(index);
    if (Number(pool.matchId) === Number(matchId) && Number(pool.status) === 0) {
      poolIdCache.set(matchId, index);
      return index;
    }
  }

  return null;
}

async function maybeTriggerOnChainMomentum(match, state, signal, over, ballId) {
  const normalizedBallId = String(ballId);
  const proofKey = `${String(signal || "BALL").toUpperCase()}:${normalizedBallId}`;

  if (
    state.seenProofBallIds.has(normalizedBallId)
    || state.seenProofKeys.has(proofKey)
    || state.submittingProofKeys.has(proofKey)
  ) {
    return;
  }

  state.seenProofBallIds.add(normalizedBallId);
  state.seenProofKeys.add(proofKey);
  state.seenProofKeyTimestamps.set(proofKey, nowSec());

  if (state.onChainSpikeCount >= MAX_PROOF_SPIKES_PER_MATCH) return;
  if (!process.env.ORACLE_PRIVATE_KEY || !process.env.MARKET_ADDRESS) {
    pushImpact(state, {
      type: "SIGNAL_ONLY",
      signal,
      over,
      poolId: null,
      txHash: null,
      ballId,
      multiplierBps: signal === "SIX" ? 12500 : 14000,
      headline: buildProofHeadline(signal, false),
      detail: "Oracle signer not configured for on-chain verification.",
      verified: false,
      timestamp: nowSec(),
    });
    return;
  }

  state.submittingProofKeys.add(proofKey);

  try {
    const feeData = await Promise.race([
      getGasPriceProvider().getFeeData(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("gas_price_fetch_timeout")), GAS_PRICE_TIMEOUT_MS)),
    ]);
    const gasPriceGwei = Number(ethers.formatUnits(feeData.gasPrice ?? 0n, "gwei"));
    if (gasPriceGwei > GAS_SAFETY_THRESHOLD_GWEI) {
      pushImpact(state, {
        type: "GAS_GUARD",
        signal,
        over,
        poolId: null,
        txHash: null,
        ballId,
        multiplierBps: signal === "SIX" ? 12500 : 14000,
        headline: `${signal} Event Deferred by Gas Guard`,
        detail: `Gas at ${gasPriceGwei.toFixed(1)} gwei exceeded the ${GAS_SAFETY_THRESHOLD_GWEI} gwei safety threshold.`,
        verified: false,
        gasPriceGwei,
        timestamp: nowSec(),
      });
      return;
    }
  } catch (error) {
    if (error?.message === "gas_price_fetch_timeout") {
      pushImpact(state, {
        type: "GAS_GUARD",
        signal,
        over,
        poolId: null,
        txHash: null,
        ballId,
        multiplierBps: signal === "SIX" ? 12500 : 14000,
        headline: `${signal} Event Deferred: RPC Unreachable`,
        detail: "Gas pricing is temporarily unavailable, so the Data Integrity Layer held this proof to avoid a blind submission.",
        verified: false,
        timestamp: nowSec(),
      });
      return;
    }

    // Keep processing when gas quoting is unavailable for non-timeout failures.
  }

  try {
    const poolId = await getOpenPoolForMatch(match.matchId);
    if (poolId === null) {
      pushImpact(state, {
        type: "SIGNAL_ONLY",
        signal,
        over,
        poolId: null,
        txHash: null,
        ballId,
        multiplierBps: signal === "SIX" ? 12500 : 14000,
        headline: buildProofHeadline(signal, false),
        detail: "No active funding pool is open for this match yet.",
        verified: false,
        timestamp: nowSec(),
      });
      return;
    }

    const multiplierBps = addMomentumSpike(state, signal, over);
    const contract = getContract(true);
    const pool = await contract.getPool(poolId);
    if (Number(pool.status) !== 0) {
      poolIdCache.delete(match.matchId);
      pushImpact(state, {
        type: "SIGNAL_ONLY",
        signal,
        over,
        poolId: null,
        txHash: null,
        ballId,
        multiplierBps,
        headline: buildProofHeadline(signal, false),
        detail: "Pool status changed before submission, so the proof was held back.",
        verified: false,
        timestamp: nowSec(),
      });
      return;
    }

    const tx = await contract.triggerEventWithMomentum(
      poolId,
      ethers.encodeBytes32String(signal),
      multiplierBps
    );
    const receipt = await tx.wait();

    if (!receipt || !receipt.hash || receipt.status === 0 || receipt.status === null) {
      throw new Error("tx_reverted_or_failed");
    }

    state.onChainSpikeCount += 1;
    state.lastProofTxHash = receipt.hash;

    pushImpact(state, {
      type: "WIRE_FLUID_PROOF",
      signal,
      over,
      poolId,
      txHash: receipt.hash,
      ballId,
      multiplierBps,
      headline: buildProofHeadline(signal, true),
      detail: buildProofDetail(signal, over, multiplierBps),
      verified: true,
      timestamp: nowSec(),
    });

    if (typeof emitProof === "function") {
      emitProof(match.matchId, {
        type: signal,
        poolId,
        matchId: match.matchId,
        multiplierBps,
        timestamp: nowSec(),
        txHash: receipt.hash,
      });
    }
  } catch (error) {
    pushImpact(state, {
      type: "SIGNAL_ONLY",
      signal,
      over,
      poolId,
      txHash: null,
      ballId,
      multiplierBps: signal === "SIX" ? 12500 : 14000,
      headline: buildProofHeadline(signal, false),
      detail: error?.message === "tx_reverted_or_failed"
        ? "The contract rejected this impact event during settlement, so the proof remains off-chain."
        : buildProofDetail(signal, over, signal === "SIX" ? 12500 : 14000),
      verified: false,
      timestamp: nowSec(),
    });
  } finally {
    state.submittingProofKeys.delete(proofKey);
  }
}

function extractTeamDescriptor(raw) {
  if (!raw || typeof raw !== "object") {
    return { id: null, name: "" };
  }

  return {
    id: raw.id ?? raw.teamId ?? raw.team_id ?? raw.batTeamId ?? raw.bowlTeamId ?? null,
    name: canonicalizeTeamName(raw.name || raw.teamName || raw.teamSName || raw.shortName || raw.batTeamName || raw.bowlTeamName || ""),
  };
}

function validateTeamDescriptor(team) {
  if (!team || !team.name || String(team.name).trim() === "") {
    return false;
  }

  if (team.id !== null && team.id !== undefined && !Number.isFinite(Number(team.id))) {
    debugLog(`[parsing] Invalid team id detected for ${team.name}: ${team.id}`);
    return false;
  }

  return true;
}

function extractVenue(raw) {
  if (!raw || typeof raw !== "object") return "Unknown Venue";
  const venueParts = [raw.ground, raw.name, raw.venue, raw.city].filter(Boolean);
  return venueParts.length > 1 ? `${venueParts[0]}, ${venueParts[1]}` : venueParts[0] || "Unknown Venue";
}

function looksLikeMatchInfo(value) {
  return Boolean(
    value
      && typeof value === "object"
      && (value.matchId !== undefined || value.match_id !== undefined)
      && (value.team1 || value.team2 || value.matchDesc || value.teamInfo)
  );
}

function collectMatchNodes(value, currentSeriesName = "", results = [], seen = new Set()) {
  if (!value || typeof value !== "object") return results;
  if (seen.has(value)) return results;
  seen.add(value);

  if (Array.isArray(value?.matchDetails)) {
    value.matchDetails.forEach((entry) => {
      if (looksLikeMatchInfo(entry?.matchInfo)) {
        results.push({ seriesName: entry?.matchInfo?.seriesName || currentSeriesName, matchInfo: entry.matchInfo });
      }
    });
  }

  const inheritedSeriesName = [
    value.seriesName,
    value.series_name,
    value.seriesAdWrapper?.seriesName,
    value.seriesAdWrapper?.series_name,
    value.seriesHeader?.name,
    currentSeriesName,
  ].find(Boolean) || "";

  if (value.matchInfo && looksLikeMatchInfo(value.matchInfo)) {
    results.push({ seriesName: inheritedSeriesName, matchInfo: value.matchInfo });
  } else if (looksLikeMatchInfo(value)) {
    results.push({ seriesName: inheritedSeriesName, matchInfo: value });
  }

  for (const child of Object.values(value)) {
    if (child && typeof child === "object") {
      collectMatchNodes(child, inheritedSeriesName, results, seen);
    }
  }

  return results;
}

function extractRunsFromInnings(raw) {
  if (!raw || typeof raw !== "object") return null;
  const value = raw.totalRuns ?? raw.runs ?? raw.score ?? raw.total ?? raw.totalScore;
  return value === null || value === undefined ? null : Number(value);
}

function extractWicketsFromInnings(raw) {
  if (!raw || typeof raw !== "object") return null;
  const value = raw.wickets ?? raw.wkts ?? raw.wicket;
  return value === null || value === undefined ? null : Number(value);
}

function extractOversFromInnings(raw) {
  if (!raw || typeof raw !== "object") return null;
  const overs = raw.overs ?? raw.oversPlayed ?? raw.overs_played ?? raw.oversDisplay;
  return overs === null || overs === undefined ? null : String(overs);
}

function deriveStage(matchInfo, seriesName) {
  const stage = matchInfo.matchDesc || matchInfo.matchDescription || matchInfo.stateTitle || matchInfo.state;
  if (stage) return String(stage);
  return seriesName || "league";
}

function normalizeCricbuzzMatchFixture(matchInfo, seriesName, phaseHint) {
  const team1 = extractTeamDescriptor(matchInfo.team1 || matchInfo.homeTeam || matchInfo.teamInfo?.team1);
  const team2 = extractTeamDescriptor(matchInfo.team2 || matchInfo.awayTeam || matchInfo.teamInfo?.team2);
  if (!validateTeamDescriptor(team1) || !validateTeamDescriptor(team2)) {
    debugLog(`[parsing] Incomplete fixture dropped: ${team1.name || "unknown"} vs ${team2.name || "unknown"}`);
    return null;
  }

  if (!isOfficialTeam(team1.name) || !isOfficialTeam(team2.name)) {
    debugLog(`[parsing] Non-PSL fixture ignored: ${team1.name} vs ${team2.name}`);
    return null;
  }

  const rawStatus = matchInfo.status || matchInfo.state || matchInfo.matchStatus || phaseHint || "";
  const startTime = toIsoString(matchInfo.startDate || matchInfo.startTime || matchInfo.startTimestamp || matchInfo.matchStartTimestamp) || new Date().toISOString();
  const normalizedStartTime = isSeasonOpenerFixture(team1.name, team2.name) ? SEASON_OPENER_START_ISO : startTime;

  const team1Score = matchInfo.team1Score?.inngs1 || matchInfo.team1Score?.innings1 || matchInfo.team1Score;
  const team2Score = matchInfo.team2Score?.inngs1 || matchInfo.team2Score?.innings1 || matchInfo.team2Score;
  const scoreSource = team2Score && extractRunsFromInnings(team2Score) !== null ? team2Score : team1Score;
  const phase = normalizePhase(rawStatus) || phaseHint || "upcoming";

  return {
    providerId: Number(matchInfo.matchId ?? matchInfo.match_id),
    teamA: team1.name,
    teamB: team2.name,
    teamAId: team1.id === null ? null : Number(team1.id),
    teamBId: team2.id === null ? null : Number(team2.id),
    venue: extractVenue(matchInfo.venueInfo || matchInfo.venue || {}),
    stage: deriveStage(matchInfo, seriesName),
    startTime: normalizedStartTime,
    phase,
    rawStatus: String(rawStatus || ""),
    winner: matchInfo.result || matchInfo.winningTeam || null,
    runs: scoreSource ? extractRunsFromInnings(scoreSource) || 0 : 0,
    wickets: scoreSource ? extractWicketsFromInnings(scoreSource) || 0 : 0,
    overs: scoreSource ? extractOversFromInnings(scoreSource) || "0.0" : "0.0",
  };
}

function dedupeFixtures(fixtures) {
  const seen = new Set();
  return fixtures.filter((fixture) => {
    const key = String(fixture.providerId || `${fixture.teamA}|${fixture.teamB}|${fixture.startTime}`);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function fetchRapidJson(path, params = {}, fallbackPaths = []) {
  const candidates = [path, ...fallbackPaths].filter(Boolean);
  let lastError = null;

  for (const candidate of candidates) {
    const url = new URL(candidate, `${CRICKET_API_BASE}/`);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-rapidapi-host": CRICKET_API_HOST,
          "x-rapidapi-key": CRICKET_API_KEY,
        },
        signal: controller.signal,
      });

      if (response.status === 429) {
        const retryAfterHeader = response.headers.get("Retry-After");
        const retryAfterSeconds = Number(retryAfterHeader);
        const error = new Error("cricbuzz_rate_limited");
        error.code = 429;
        error.retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : DEFAULT_RATE_LIMIT_BACKOFF_MS;
        throw error;
      }

      if (!response.ok) {
        const error = new Error(`cricbuzz_http_${response.status}`);
        error.status = response.status;
        throw error;
      }

      return await response.json();
    } catch (error) {
      lastError = error;
      const shouldTryNext = error?.status === 404 || error?.message === "cricbuzz_http_404";
      if (!shouldTryNext || candidate === candidates[candidates.length - 1]) {
        throw error;
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error("cricbuzz_unknown_error");
}

async function fetchMatchList(type) {
  const endpoint = MATCH_LIST_ENDPOINTS[type];
  if (!endpoint) {
    throw new Error(`cricbuzz_unsupported_match_type_${type}`);
  }

  const payload = await fetchRapidJson(endpoint);

  const nodes = collectMatchNodes(payload);
  return dedupeFixtures(
    nodes
      .filter((node) => isPslSeriesName(node.seriesName))
      .map((node) => normalizeCricbuzzMatchFixture(node.matchInfo, node.seriesName, type === "live" ? "live" : type === "recent" ? "finished" : "upcoming"))
      .filter(Boolean)
  );
}

function pickActiveInnings(scoreCards = []) {
  if (!Array.isArray(scoreCards) || scoreCards.length === 0) {
    debugLog("[parsing] Scorecard payload missing scoreCard entries");
    return null;
  }

  const liveInnings = scoreCards.find((inning) => normalizePhase(inning?.inningsStatus || inning?.status || inning?.scoreDetails?.status) === "live");
  if (liveInnings) return liveInnings;

  const inningsWithScore = [...scoreCards].reverse().find((inning) => {
    const scoreDetails = inning?.scoreDetails || inning?.inningsScore || inning;
    return extractRunsFromInnings(scoreDetails) !== null;
  });

  return inningsWithScore || scoreCards[scoreCards.length - 1];
}

function normalizeScorecard(matchId, payload) {
  const scoreCards = Array.isArray(payload?.scoreCard) ? payload.scoreCard : Array.isArray(payload?.scorecard) ? payload.scorecard : [];
  const activeInnings = pickActiveInnings(scoreCards);
  const scoreDetails = activeInnings?.scoreDetails || activeInnings?.inningsScore || activeInnings || {};
  const matchHeader = payload?.matchHeader || payload?.header || {};
  const team1 = extractTeamDescriptor(matchHeader.team1 || payload?.team1 || activeInnings?.batTeamDetails || {});
  const team2 = extractTeamDescriptor(matchHeader.team2 || payload?.team2 || activeInnings?.bowlTeamDetails || {});
  const overs = extractOversFromInnings(scoreDetails) || "0.0";
  const inningsId = Number(activeInnings?.inningsId || activeInnings?.inngsId || scoreDetails?.inningsId || 1);

  const firstInnings = scoreCards[0]?.scoreDetails || scoreCards[0] || null;

  return {
    providerId: Number(matchId),
    innings: Number.isFinite(inningsId) && inningsId > 0 ? inningsId : 1,
    runs: extractRunsFromInnings(scoreDetails) || 0,
    wickets: extractWicketsFromInnings(scoreDetails) || 0,
    overs,
    target: Number(matchHeader?.target || payload?.miniscore?.target || activeInnings?.target || 0) || null,
    firstInningsRuns: firstInnings ? extractRunsFromInnings(firstInnings) : null,
    rawStatus: String(matchHeader?.status || matchHeader?.state || payload?.status || ""),
    phase: normalizePhase(matchHeader?.status || matchHeader?.state || payload?.status) || "live",
    completed: normalizePhase(matchHeader?.status || matchHeader?.state || payload?.status) === "finished",
    winner: matchHeader?.result || payload?.result || null,
    teamA: team1.name,
    teamB: team2.name,
    teamAId: team1.id === null ? null : Number(team1.id),
    teamBId: team2.id === null ? null : Number(team2.id),
  };
}

function extractCommentaryText(raw) {
  if (!raw || typeof raw !== "object") return "";
  return String(
    raw.commText
      || raw.commtxt
      || raw.commentaryText
      || raw.text
      || raw.commentText
      || raw.eventText
      || raw.event?.text
      || raw.overSummary
      || ""
  ).trim();
}

function detectSignalFromCommentary(text) {
  const upper = String(text || "").toUpperCase();
  if (upper.includes("WICKET") || upper.includes(" OUT")) return "WICKET";
  if (upper.includes("SIX")) return "SIX";
  return null;
}

function detectSignalFromEventType(eventType) {
  const upper = String(eventType || "").toUpperCase();
  if (upper.includes("WICKET") || upper.includes("OUT")) return "WICKET";
  if (upper.includes("SIX")) return "SIX";
  return null;
}

function normalizeCommentaryEntries(matchId, payload) {
  const list = Array.isArray(payload?.commentaryList)
    ? payload.commentaryList
    : Array.isArray(payload?.commentary)
      ? payload.commentary
      : Array.isArray(payload?.comwrapper)
        ? payload.comwrapper.map((entry) => entry?.commentary || entry).filter(Boolean)
        : [];

  const entries = list
    .map((raw) => {
      const text = extractCommentaryText(raw);
      if (!text) return null;

      const overNumber = raw.overNumber ?? raw.overNum ?? raw.overnum ?? raw.over ?? raw.o_summary?.o_no ?? 0;
      const ballNumber = raw.ballNbr ?? raw.ballNo ?? raw.ballnbr ?? raw.ball ?? raw.deliveryNo ?? 0;
      const over = `${Number(overNumber) || 0}.${Number(ballNumber) || 0}`;
      const signal = detectSignalFromCommentary(text) || detectSignalFromEventType(raw.eventType || raw.eventtype);
      const commentId = raw.ballId
        || raw.commentaryId
        || raw.commId
        || raw.commtxt
        || raw.id
        || `${matchId}-${over}-${normalizeText(text).slice(0, 32)}`;

      return {
        id: String(commentId),
        over,
        result: signal || text,
        eventType: signal || "BALL",
        runs: signal === "SIX" ? 6 : 0,
        isWicket: signal === "WICKET",
        isSix: signal === "SIX",
        timestamp: Number(raw.timestamp || raw.ts || raw.lastUpdatedTime || nowSec()),
        text,
        signal,
      };
    })
    .filter(Boolean)
    .sort((left, right) => Number(left.timestamp) - Number(right.timestamp));

  return {
    entries,
    signalEntries: entries.filter((entry) => Boolean(entry.signal)),
  };
}

async function fetchLiveScorecard(matchId) {
  const payload = await fetchRapidJson(SCORECARD_ENDPOINT(matchId));
  return normalizeScorecard(matchId, payload);
}

async function fetchLiveCommentary(matchId) {
  const payload = await fetchRapidJson(COMMENTARY_ENDPOINT(matchId));
  return normalizeCommentaryEntries(matchId, payload);
}

function applyScheduleFields(target, incoming) {
  target.providerId = incoming.providerId ?? target.providerId ?? null;
  target.teamA = canonicalizeTeamName(incoming.teamA || target.teamA);
  target.teamB = canonicalizeTeamName(incoming.teamB || target.teamB);
  target.teamAId = incoming.teamAId ?? target.teamAId ?? null;
  target.teamBId = incoming.teamBId ?? target.teamBId ?? null;
  target.venue = incoming.venue || target.venue;
  target.stage = incoming.stage || target.stage;
  target.startTime = isSeasonOpenerFixture(target.teamA, target.teamB)
    ? SEASON_OPENER_START_ISO
    : (incoming.startTime || target.startTime);
}

function upsertScheduleMatch(incoming) {
  if (incoming.providerId !== null && incoming.providerId !== undefined && providerToInternalMatchId.has(Number(incoming.providerId))) {
    const existing = scheduleById.get(providerToInternalMatchId.get(Number(incoming.providerId)));
    if (existing) {
      applyScheduleFields(existing, incoming);
      return existing;
    }
  }

  const byProvider = incoming.providerId !== null && incoming.providerId !== undefined
    ? schedule.find((match) => Number(match.providerId) === Number(incoming.providerId))
    : null;
  if (byProvider) {
    applyScheduleFields(byProvider, incoming);
    providerToInternalMatchId.set(Number(incoming.providerId), Number(byProvider.matchId));
    return byProvider;
  }

  const byTeams = schedule.find((match) => matchSignature(match.teamA, match.teamB) === matchSignature(incoming.teamA, incoming.teamB));
  if (byTeams) {
    applyScheduleFields(byTeams, incoming);
    if (incoming.providerId !== null && incoming.providerId !== undefined) {
      providerToInternalMatchId.set(Number(incoming.providerId), Number(byTeams.matchId));
    }
    return byTeams;
  }

  const nextId = schedule.length;
  const created = {
    matchId: nextId,
    providerId: incoming.providerId || null,
    teamA: incoming.teamA,
    teamB: incoming.teamB,
    teamAId: incoming.teamAId || null,
    teamBId: incoming.teamBId || null,
    venue: incoming.venue || "Unknown Venue",
    stage: incoming.stage || "league",
    startTime: incoming.startTime || new Date().toISOString(),
  };

  schedule.push(created);
  scheduleById.set(nextId, created);
  if (incoming.providerId !== null && incoming.providerId !== undefined) {
    providerToInternalMatchId.set(Number(incoming.providerId), nextId);
  }
  return created;
}

async function processSignalEntries(match, state, signalEntries) {
  const timestamp = nowSec();

  for (const entry of signalEntries) {
    const ballId = String(entry.id);
    if (state.seenBallIds.has(ballId)) continue;

    state.seenBallIds.add(ballId);
    state.seenBallTimestamps.set(ballId, timestamp);
    await maybeTriggerOnChainMomentum(match, state, entry.signal, entry.over, ballId);
  }

  for (const [ballId, seenAt] of state.seenBallTimestamps.entries()) {
    if (timestamp - seenAt > SIGNAL_RETENTION_SECONDS) {
      state.seenBallTimestamps.delete(ballId);
      state.seenBallIds.delete(ballId);
    }
  }

  for (const [proofKey, seenAt] of state.seenProofKeyTimestamps.entries()) {
    if (timestamp - seenAt > SIGNAL_RETENTION_SECONDS) {
      state.seenProofKeyTimestamps.delete(proofKey);
      state.seenProofKeys.delete(proofKey);
    }
  }
}

function getLockedOpenerMatch() {
  return scheduleById.get(OPENER_FALLBACK_MATCH_ID) || schedule[0] || null;
}

function buildUpcomingState() {
  const lockedOpener = getLockedOpenerMatch();
  if (!lockedOpener) return null;

  return {
    matchId: OPENER_FALLBACK_MATCH_ID,
    providerId: lockedOpener.providerId ?? null,
    teamA: lockedOpener.teamA,
    teamB: lockedOpener.teamB,
    venue: lockedOpener.venue,
    startTime: SEASON_OPENER_START_ISO,
    startUnix: Math.floor(new Date(SEASON_OPENER_START_ISO).getTime() / 1000),
    status: streamConfig.status === "LIVE" ? "LIVE" : "IDLE",
  };
}

function getOpenerDaysRemaining() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const openerParts = formatter.formatToParts(new Date(SEASON_OPENER_START_ISO));
  const currentParts = formatter.formatToParts(new Date());
  const openerDate = `${openerParts.find((part) => part.type === "year")?.value}-${openerParts.find((part) => part.type === "month")?.value}-${openerParts.find((part) => part.type === "day")?.value}`;
  const currentDate = `${currentParts.find((part) => part.type === "year")?.value}-${currentParts.find((part) => part.type === "month")?.value}-${currentParts.find((part) => part.type === "day")?.value}`;
  const openerDayUnix = Math.floor(new Date(`${openerDate}T00:00:00+05:00`).getTime() / 1000);
  const currentDayUnix = Math.floor(new Date(`${currentDate}T00:00:00+05:00`).getTime() / 1000);
  return Math.max(0, Math.floor((openerDayUnix - currentDayUnix) / 86400));
}

function logOracleSyncBanner() {
  console.log(`[WIREFLUID ORACLE] Synced with Cricbuzz V1. Target: PSL 11 Opener (${getOpenerDaysRemaining()} Days Remaining).`);
}

function applyCommentaryState(state, commentary) {
  state.commentary = commentary.entries.slice(-20);
  state.recentBalls = commentary.entries.slice(-12);
  state.lastBall = state.recentBalls[state.recentBalls.length - 1] || null;
  for (const entry of commentary.entries) {
    state.seenCommentaryIds.add(entry.id);
  }
  if (state.seenCommentaryIds.size > 500) {
    state.seenCommentaryIds = new Set(Array.from(state.seenCommentaryIds).slice(-300));
  }
}

function applyFinishedFixture(fixture) {
  const match = upsertScheduleMatch(fixture);
  const state = initState(match);
  state.providerId = fixture.providerId;
  state.externalPhase = "finished";
  state.score = {
    runs: fixture.runs ?? state.score.runs,
    wickets: fixture.wickets ?? state.score.wickets,
  };
  state.balls = Math.max(state.balls, ballsFromOverText(fixture.overs || oversFromBalls(state.balls)));
  state.completed = true;
  state.winner = fixture.winner || state.winner;
  state.updatedAt = nowSec();
}

async function applyLiveUpdates(fixtures) {
  const activeProviderIds = new Set(fixtures.map((fixture) => Number(fixture.providerId)).filter(Number.isFinite));
  const updatedMatchIds = [];
  const liveSnapshots = await Promise.all(fixtures.map(async (fixture) => {
    try {
      const [scorecard, commentary] = await Promise.all([
        fetchLiveScorecard(fixture.providerId),
        fetchLiveCommentary(fixture.providerId),
      ]);
      return { fixture, scorecard, commentary, error: null };
    } catch (error) {
      debugLog(`[oracle] Live snapshot skipped for ${fixture.providerId}: ${error?.message || "unknown_error"}`);
      return { fixture, scorecard: null, commentary: null, error };
    }
  }));

  for (const snapshot of liveSnapshots) {
    if (snapshot.error || !snapshot.scorecard || !snapshot.commentary) {
      continue;
    }

    const mergedFixture = {
      ...snapshot.fixture,
      ...snapshot.scorecard,
      phase: snapshot.scorecard.phase || "live",
      rawStatus: snapshot.scorecard.rawStatus || snapshot.fixture.rawStatus,
      completed: snapshot.scorecard.completed,
      winner: snapshot.scorecard.winner || snapshot.fixture.winner || null,
      teamA: snapshot.scorecard.teamA || snapshot.fixture.teamA,
      teamB: snapshot.scorecard.teamB || snapshot.fixture.teamB,
      teamAId: snapshot.scorecard.teamAId ?? snapshot.fixture.teamAId ?? null,
      teamBId: snapshot.scorecard.teamBId ?? snapshot.fixture.teamBId ?? null,
    };

    const match = upsertScheduleMatch(mergedFixture);
    const state = initState(match);
    state.providerId = mergedFixture.providerId;
    state.externalPhase = mergedFixture.completed ? "finished" : "live";
    state.innings = mergedFixture.innings || 1;
    state.score = {
      runs: mergedFixture.runs,
      wickets: mergedFixture.wickets,
    };
    state.balls = ballsFromOverText(mergedFixture.overs);
    state.target = mergedFixture.target;
    state.firstInningsRuns = mergedFixture.firstInningsRuns;
    state.completed = Boolean(mergedFixture.completed);
    state.winner = mergedFixture.winner;
    applyCommentaryState(state, snapshot.commentary);
    await processSignalEntries(match, state, snapshot.commentary.signalEntries);
    state.updatedAt = nowSec();
    updatedMatchIds.push(Number(match.matchId));
    broadcastMatch(match.matchId);
  }

  finalizeInactiveLiveStates(activeProviderIds);
  return updatedMatchIds;
}

function finalizeInactiveLiveStates(activeProviderIds = new Set()) {
  for (const [matchId, state] of stateByMatchId.entries()) {
    const providerId = Number(state.providerId);
    if (!Number.isFinite(providerId) || activeProviderIds.has(providerId)) continue;
    if (normalizePhase(state.externalPhase) !== "live") continue;

    state.externalPhase = "finished";
    state.completed = true;
    state.updatedAt = nowSec();
    broadcastMatch(matchId);
  }
}

async function refreshUpcomingSchedule(force = false) {
  if (!force && Date.now() - scoutRefreshedAt < UPCOMING_REFRESH_MS) return;
  const fixtures = await fetchMatchList("upcoming");
  for (const fixture of fixtures) {
    upsertScheduleMatch(fixture);
  }
  scoutRefreshedAt = Date.now();
}

async function refreshRecentSchedule(force = false) {
  if (!force && Date.now() - recentRefreshedAt < RECENT_REFRESH_MS) return;
  try {
    const recentFixtures = await fetchMatchList("recent");
    recentFixtures.forEach(applyFinishedFixture);
    recentRefreshedAt = Date.now();
  } catch (error) {
    debugLog(`[oracle] Recent Cricbuzz refresh skipped: ${error?.message || "unknown_error"}`);
  }
}

function broadcastSchedule() {
  if (typeof emitBroadcast !== "function") return;
  emitBroadcast({
    type: "schedule_update",
    data: {
      now: nowSec(),
      mode: streamConfig.mode,
      reason: streamConfig.reason,
      status: streamConfig.status,
      activeMatchId: streamConfig.activeMatchId,
      teams: OFFICIAL_2026_TEAMS,
      featuredTeam: FEATURED_TEAM,
      featuredStyle: FEATURED_STYLE,
      matches: getScheduleSnapshot(),
    },
  });
}

function broadcastStreamStatus() {
  if (typeof emitBroadcast !== "function") return;
  emitBroadcast({
    type: "stream_status",
    data: getStreamStatus(),
  });
}

function broadcastMatch(matchId) {
  if (typeof emitBroadcast !== "function") return;
  const snapshot = getMatchSnapshot(matchId);
  if (!snapshot) return;
  emitBroadcast({
    type: "match_update",
    data: snapshot,
  });
}

async function sourceTick() {
  if (!engineRunning) return;

  if (Date.now() < apiBackoffUntil) {
    streamConfig.reason = "cricbuzz_rate_limited";
    streamConfig.status = "IDLE";
    streamConfig.activeMatchId = null;
    broadcastSchedule();
    broadcastStreamStatus();
    return;
  }

  if (streamConfig.mode !== "api") {
    streamConfig.status = "IDLE";
    streamConfig.reason = "offline_no_api_key";
    streamConfig.activeMatchId = null;
    broadcastSchedule();
    broadcastStreamStatus();
    return;
  }

  try {
    await refreshUpcomingSchedule();
    await refreshRecentSchedule();

    const discoveredLiveFixtures = await fetchMatchList("live");
    const liveFixtures = discoveredLiveFixtures.filter((fixture) => fixture.phase === "live");

    if (liveFixtures.length === 0) {
      finalizeInactiveLiveStates(new Set());
      streamConfig.reason = "synchronized_standby";
      streamConfig.status = "IDLE";
      streamConfig.activeMatchId = null;
    } else {
      const updatedMatchIds = await applyLiveUpdates(liveFixtures);
      if (updatedMatchIds.length === 0) {
        streamConfig.reason = "synchronized_standby";
        streamConfig.status = "IDLE";
        streamConfig.activeMatchId = null;
      } else {
        streamConfig.reason = "cricbuzz_live";
        streamConfig.status = "LIVE";
        streamConfig.activeMatchId = Number(updatedMatchIds[0]);
      }
    }
  } catch (error) {
    streamConfig.reason = error?.code === 429 ? "cricbuzz_rate_limited" : "cricbuzz_error";
    streamConfig.status = "IDLE";
    streamConfig.activeMatchId = null;
    if (error?.code === 429) {
      apiBackoffUntil = Date.now() + Math.min(error?.retryAfterMs || DEFAULT_RATE_LIMIT_BACKOFF_MS, 5 * 60 * 1000);
    }
    console.error(`[oracle] Cricbuzz fetch failed: ${error?.message || streamConfig.reason}`);
  }

  broadcastSchedule();
  broadcastStreamStatus();
}

function getIntervalMs() {
  return LIVE_API_POLL_MS;
}

function startLiveEngine({ onProofEvent, onBroadcast } = {}) {
  emitProof = onProofEvent || null;
  emitBroadcast = onBroadcast || null;

  if (engineRunning) return;
  engineRunning = true;

  streamTimer = setInterval(() => {
    sourceTick().catch((error) => {
      console.error(`[oracle] Live engine tick failed: ${error?.message || "unknown_error"}`);
    });
  }, getIntervalMs());

  sourceTick().then(() => {
    logOracleSyncBanner();
  }).catch((error) => {
    console.error(`[oracle] Live engine bootstrap failed: ${error?.message || "unknown_error"}`);
  });

  debugLog(`[oracle] Live engine started in ${streamConfig.mode} mode (${getIntervalMs()}ms interval)`);
}

function stopLiveEngine() {
  engineRunning = false;
  if (!streamTimer) return;
  clearInterval(streamTimer);
  streamTimer = null;
}

function serializeState(state) {
  return {
    innings: state.innings,
    overs: oversFromBalls(state.balls),
    runs: state.score.runs,
    wickets: state.score.wickets,
    score: state.score,
    target: state.target,
    firstInningsRuns: state.firstInningsRuns,
    scoreLine: buildScoreLine(state),
    completed: state.completed,
    winner: state.winner,
    commentary: state.commentary.slice(-20),
    recentBalls: state.recentBalls.slice(-12),
    lastSixBalls: state.recentBalls.slice(-6),
    momentumSpikes: state.momentumSpikes.slice(-12),
    impactFeed: state.impactFeed.slice(-10),
    lastBall: state.lastBall,
    lastProofTxHash: state.lastProofTxHash,
    updatedAt: state.updatedAt,
    status: state.externalPhase === "live" ? "LIVE" : "IDLE",
    source: streamConfig.mode,
  };
}

function getScheduleSnapshot() {
  const now = nowSec();

  return schedule.map((match) => {
    const state = stateByMatchId.get(match.matchId) || null;
    const phase = state
      ? (normalizePhase(state.externalPhase) || (state.completed ? "finished" : "live"))
      : resolveSchedulePhase(match, now);

    return {
      ...match,
      startUnix: getStartUnix(match),
      endUnix: getEndUnix(match),
      phase,
      scoreLine: state ? buildScoreLine(state) : null,
      lastBall: state?.lastBall || null,
      winner: state?.winner || null,
      momentumSpikes: state?.momentumSpikes?.slice(-5) || [],
      updatedAt: state?.updatedAt || null,
      status: phase === "live" ? "LIVE" : "IDLE",
      source: state ? streamConfig.mode : null,
      featuredTeam: isFeaturedMatch(match.teamA, match.teamB),
      styleVariant: isFeaturedMatch(match.teamA, match.teamB) ? FEATURED_STYLE : "default",
    };
  });
}

function getMatchSnapshot(matchId) {
  const match = scheduleById.get(Number(matchId));
  if (!match) return null;

  const state = stateByMatchId.get(Number(matchId));
  if (!state) return null;

  const phase = normalizePhase(state.externalPhase) || (state.completed ? "finished" : "live");
  if (phase !== "live") return null;

  return {
    match: {
      ...match,
      startUnix: getStartUnix(match),
      endUnix: getEndUnix(match),
      phase,
      status: "LIVE",
      featuredTeam: isFeaturedMatch(match.teamA, match.teamB),
      styleVariant: isFeaturedMatch(match.teamA, match.teamB) ? FEATURED_STYLE : "default",
    },
    state: {
      ...serializeState(state),
      phase,
      status: "LIVE",
      styleVariant: isFeaturedMatch(match.teamA, match.teamB) ? FEATURED_STYLE : "default",
    },
  };
}

function getNextUpcomingMatch() {
  const lockedOpener = getLockedOpenerMatch();
  if (lockedOpener && getStartUnix(lockedOpener) > nowSec()) {
    return {
      ...lockedOpener,
      matchId: OPENER_FALLBACK_MATCH_ID,
      startTime: SEASON_OPENER_START_ISO,
      startUnix: Math.floor(new Date(SEASON_OPENER_START_ISO).getTime() / 1000),
    };
  }

  const now = nowSec();
  return schedule
    .filter((match) => getStartUnix(match) > now)
    .sort((left, right) => getStartUnix(left) - getStartUnix(right))[0] || null;
}

function getStreamStatus() {
  const next = getNextUpcomingMatch();
  return {
    mode: streamConfig.mode,
    reason: streamConfig.reason,
    status: streamConfig.status,
    activeMatchId: streamConfig.activeMatchId,
    apiConfigured: Boolean(CRICKET_API_KEY),
    pollMs: getIntervalMs(),
    apiBase: CRICKET_API_BASE,
    endpoint: MATCH_LIST_ENDPOINTS.live,
    upcomingState: buildUpcomingState(),
    nextMatch: next ? {
      matchId: next.matchId ?? OPENER_FALLBACK_MATCH_ID,
      teamA: next.teamA,
      teamB: next.teamB,
      startTime: next.startTime || SEASON_OPENER_START_ISO,
      startUnix: next.startUnix || getStartUnix(next),
      venue: next.venue,
    } : null,
  };
}

module.exports = {
  OFFICIAL_2026_TEAMS,
  FEATURED_TEAM,
  startLiveEngine,
  stopLiveEngine,
  getScheduleSnapshot,
  getMatchSnapshot,
  getStreamStatus,
  getNextUpcomingMatch,
};