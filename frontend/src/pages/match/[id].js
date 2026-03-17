import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/router";
import { ethers } from "ethers";
import { useAccount } from "wagmi";
import Layout from "../../components/Layout";
import PoolCard from "../../components/PoolCard";
import EventFeed from "../../components/EventFeed";
import TicketShop from "../../components/TicketShop";
import TipPlayer from "../../components/TipPlayer";
import JudgeModePanel from "../../components/JudgeModePanel";
import InteractiveCard from "../../components/InteractiveCard";
import CountUpValue from "../../components/CountUpValue";
import LiveMatchTracker from "../../components/LiveMatchTracker";
import TeamLogo from "../../components/TeamLogo";
import { getMarketContract, getTicketContract, hasForcedVerifiedTicket, MATCH_STATUS, TICKET_ADDRESS } from "../../lib/contract";
import { PSL_MAIN_LOGO, getTeamBranding } from "../../lib/teamBranding";

const TABS = ["Funding Pools", "Verified Tickets", "Direct Donations"];

export default function MatchPage() {
  const forceVerifiedTicket = hasForcedVerifiedTicket();
  const router      = useRouter();
  const { id }      = router.query;
  const { address } = useAccount();

  const [match,      setMatch]      = useState(null);
  const [pools,      setPools]      = useState([]);
  const [userStakes, setStakes]     = useState({});
  const [points,     setPoints]     = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [activeTab,  setActiveTab]  = useState(0);
  const [premiumPools, setPremiumPools] = useState({});
  const [momentumBps, setMomentumBps] = useState(10000);
  const [userHasTicket, setUserHasTicket] = useState(false);
  const [liveState, setLiveState] = useState(null);
  const [headlineMetrics, setHeadlineMetrics] = useState({
    impactRoutedEth: "0.0000",
    premiumParticipationPct: "0",
    premiumParticipationRaw: "0 / 0",
    verifiedFanConversionPct: "0",
    verifiedFanConversionRaw: "0 / 0",
  });

  async function loadHeadline(provider, contract, matchPools, premiumMap) {
    try {
      const matchPoolIds = new Set(matchPools.map(({ id: poolId }) => Number(poolId)));

      let proofEvents = [];
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/events/${id}`
        );
        if (res.ok) {
          const data = await res.json();
          proofEvents = Array.isArray(data.events) ? data.events : [];
        }
      } catch {
        // Oracle may be offline locally.
      }

      const routedWei = proofEvents
        .filter((ev) => ev.type === "TIP+IMPACT")
        .reduce((acc, ev) => acc + BigInt(ev.impactWei || "0"), 0n);

      const stakedLogs = await contract.queryFilter(contract.filters.Staked(), 0, "latest");
      const stakers = new Set();
      const premiumStakers = new Set();

      for (const log of stakedLogs) {
        const poolId = Number(log.args.poolId);
        if (!matchPoolIds.has(poolId)) continue;
        const fan = String(log.args.staker).toLowerCase();
        stakers.add(fan);
        if (premiumMap[poolId]) premiumStakers.add(fan);
      }

      const tippedLogs = await contract.queryFilter(contract.filters.PlayerTipped(), 0, "latest");
      const engagedFans = new Set(stakers);
      for (const log of tippedLogs) {
        if (Number(log.args.matchId) !== Number(id)) continue;
        engagedFans.add(String(log.args.fan).toLowerCase());
      }

      let ticketHolders = new Set();
      if (TICKET_ADDRESS) {
        try {
          const ticket = getTicketContract(provider);
          const categoryCount = Number(await ticket.categoryCount());
          const cats = await Promise.all(
            Array.from({ length: categoryCount }, (_, i) => ticket.categories(i))
          );
          const matchCategoryIds = new Set(
            cats
              .map((c, idx) => ({ c, idx }))
              .filter(({ c }) => Number(c.matchId) === Number(id))
              .map(({ idx }) => idx)
          );

          const buyLogs = await ticket.queryFilter(ticket.filters.TicketPurchased(), 0, "latest");
          ticketHolders = new Set(
            buyLogs
              .filter((l) => matchCategoryIds.has(Number(l.args.categoryId)))
              .map((l) => String(l.args.buyer).toLowerCase())
          );
        } catch {
          ticketHolders = new Set();
        }
      }

      const premiumPct = stakers.size
        ? ((premiumStakers.size / stakers.size) * 100).toFixed(1)
        : "0";
      const conversionPct = engagedFans.size
        ? ((ticketHolders.size / engagedFans.size) * 100).toFixed(1)
        : "0";

      setHeadlineMetrics({
        impactRoutedEth: Number(ethers.formatEther(routedWei)).toFixed(4),
        premiumParticipationPct: premiumPct,
        premiumParticipationRaw: `${premiumStakers.size} / ${stakers.size}`,
        verifiedFanConversionPct: conversionPct,
        verifiedFanConversionRaw: `${ticketHolders.size} / ${engagedFans.size}`,
      });
    } catch {
      // Do not block match page render if metrics fail.
    }
  }

  const load = useCallback(async () => {
    if (id === undefined) return;
    try {
      const rpc      = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
      const provider = new ethers.JsonRpcProvider(rpc);
      const contract = getMarketContract(provider);

      // Parallel: match data + pool count + user points
      const [matchData, poolCountBig, pts, liveMomentum] = await Promise.all([
        contract.getMatch(id),
        contract.poolCount(),
        address ? contract.getPoints(address) : Promise.resolve(null),
        contract.matchMomentumBps(id),
      ]);

      const poolCount = Number(poolCountBig);

      // Parallel: fetch all pools at once
      const allPools = await Promise.all(
        Array.from({ length: poolCount }, (_, i) => contract.getPool(i))
      );

      const matchPools = allPools
        .map((pool, i) => ({ id: i, pool }))
        .filter(({ pool }) => Number(pool.matchId) === Number(id));

      const premiumEntries = await Promise.all(
        matchPools.map(async ({ id: poolId }) => [poolId, await contract.poolPremiumOnly(poolId)])
      );
      const premiumMap = {};
      premiumEntries.forEach(([poolId, isPremium]) => {
        premiumMap[poolId] = isPremium;
      });

      // Parallel: fetch user stakes for this match's pools only
      const stakeMap = {};
      if (address && matchPools.length > 0) {
        const stakeResults = await Promise.all(
          matchPools.map(({ id: poolId }) => contract.getStake(poolId, address))
        );
        matchPools.forEach(({ id: poolId }, idx) => {
          stakeMap[poolId] = stakeResults[idx];
        });
      }

      setMatch(matchData);
      setPools(matchPools);
      setStakes(stakeMap);
      setPremiumPools(premiumMap);
      setMomentumBps(Number(liveMomentum || 10000));

      if (forceVerifiedTicket) {
        setUserHasTicket(true);
      } else if (address && TICKET_ADDRESS) {
        try {
          const has = await getTicketContract(provider).hasTicket(id, address);
          setUserHasTicket(Boolean(has));
        } catch {
          setUserHasTicket(false);
        }
      } else {
        setUserHasTicket(false);
      }

      if (pts !== null) setPoints(Number(pts));

      await loadHeadline(provider, contract, matchPools, premiumMap);
    } catch (e) {
      setError("Failed to load match data.");
    } finally {
      setLoading(false);
    }
  }, [id, address]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (id === undefined) return;

    let closed = false;
    let reconnectTimer = null;
    let socket = null;

    async function bootstrap() {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/live/state/${id}`
        );
        if (!res.ok) {
          if (!closed) setLiveState(null);
          return;
        }
        const data = await res.json();
        if (!closed) setLiveState(data);
      } catch {
        if (!closed) setLiveState(null);
      }
    }

    function connect() {
      const oracleHttp = process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000";
      const wsUrl = `${oracleHttp.replace(/^http/i, "ws")}/live/ws`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "subscribe_match", matchId: Number(id) }));
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg?.type === "match_update" && Number(msg?.data?.match?.matchId) === Number(id)) {
            setLiveState(msg.data);
          }
          if (msg?.type === "stream_status" && msg?.data?.status !== "LIVE") {
            setLiveState(null);
          }
        } catch {
          // Ignore malformed websocket payloads.
        }
      };

      socket.onclose = () => {
        if (closed) return;
        reconnectTimer = setTimeout(connect, 1500);
      };
    }

    bootstrap();
    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && socket.readyState <= 1) {
        socket.close();
      }
    };
  }, [id]);

  if (loading) {
    return (
      <Layout title="Loading…">
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          {[1, 2, 3].map(i => <div key={i} className="card h-48 animate-pulse bg-mauve-900/20" />)}
        </div>
      </Layout>
    );
  }

  if (error || !match) {
    return (
      <Layout title="Error">
        <div className="card text-red-400">{error || "Match not found"}</div>
      </Layout>
    );
  }

  const chainStatus = MATCH_STATUS[Number(match.status)] ?? "Unknown";
  const teamABranding = getTeamBranding(match.teamA);
  const teamBBranding = getTeamBranding(match.teamB);
  const livePhase = liveState?.state?.phase;
  const status = livePhase
    ? (livePhase === "live" ? "Live" : livePhase === "finished" ? "Finished" : "Upcoming")
    : chainStatus;
  const kickoff = liveState?.match?.startUnix
    ? new Date(Number(liveState.match.startUnix) * 1000)
    : new Date(Number(match.kickoff) * 1000);
  const isLive  = livePhase ? livePhase === "live" : Number(match.status) === 1;

  return (
    <Layout title={`${match.teamA} vs ${match.teamB} · PSL Impact`}>
      {/* Match header */}
      <div className="mb-6 reveal">
        <div className="flex items-center gap-2 mb-2">
          <TeamLogo url={PSL_MAIN_LOGO} mark="PSL" accent="rgba(57, 255, 20, 0.4)" glowColor="rgba(57, 255, 20, 0.4)" alt="PSL logo" size={38} rounded="xl" padding={4} />
          {isLive && <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse-slow" />}
          <span className="tag">{isLive ? "🔴 LIVE" : status}</span>
          <span className="text-xs text-mauve-500">Match #{id}</span>
        </div>
        <div className="mb-3 flex items-center gap-3">
          {teamABranding ? <TeamLogo url={teamABranding.logo} mark={teamABranding.mark} accent={teamABranding.accent} alt={`${match.teamA} logo`} size={52} padding={5} /> : null}
          {teamBBranding ? <TeamLogo url={teamBBranding.logo} mark={teamBBranding.mark} accent={teamBBranding.accent} alt={`${match.teamB} logo`} size={52} padding={5} /> : null}
        </div>
        <h1 className="font-display text-3xl font-bold text-white mb-1">
          {match.teamA}{" "}
          <span className="text-mauve-500 font-normal">vs</span>{" "}
          {match.teamB}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-mauve-400">
          <span>📍 {match.venue}</span>
          <span>·</span>
          <span>🕐 {kickoff.toLocaleString("en-PK")}</span>
        </div>
        <p className="text-sm text-mauve-300 mt-3 max-w-2xl leading-relaxed">
          This match combines verified fan access with transparent cricket program funding.
          Match milestones update program allocation weights and every disbursement is recorded on-chain.
        </p>
        {liveState?.state?.scoreLine && (
          <p className="text-sm text-mauve-200 mt-2">
            Live score: {liveState.state.scoreLine}
          </p>
        )}
      </div>

      {/* Impact points badge */}
      {address && points !== null && (
        <InteractiveCard className="card mb-6 flex items-center justify-between reveal">
          <div>
            <p className="stat-label">Your Impact Points</p>
            <p className="stat-value"><CountUpValue value={points} duration={850} /> pts</p>
            <p className="text-xs text-mauve-500 mt-1">
              Allocation weight: {(Number(momentumBps || 10000) / 10000).toFixed(2)}x
            </p>
            <p className="text-xs text-mauve-500 mt-1">
              Verified fan: {userHasTicket ? `✔ ${forceVerifiedTicket ? "Local test ticket active" : "Confirmed"}` : "No ticket yet"}
            </p>
          </div>
          <span className="text-3xl">⭐</span>
        </InteractiveCard>
      )}

      <div className="grid sm:grid-cols-3 gap-3 mb-6 reveal">
        <InteractiveCard className="metric-card py-4">
          <p className="stat-label">Donations Routed to Programs</p>
          <p className="stat-value"><CountUpValue value={headlineMetrics.impactRoutedEth} decimals={4} duration={900} /> ETH</p>
        </InteractiveCard>
        <InteractiveCard className="metric-card py-4">
          <p className="stat-label">Verified Fan Contributors</p>
          <p className="stat-value"><CountUpValue value={headlineMetrics.premiumParticipationPct} decimals={1} duration={900} />%</p>
          <p className="text-xs text-mauve-500 mt-1">{headlineMetrics.premiumParticipationRaw} fans</p>
        </InteractiveCard>
        <InteractiveCard className="metric-card py-4">
          <p className="stat-label">Verified Fan Conversion</p>
          <p className="stat-value"><CountUpValue value={headlineMetrics.verifiedFanConversionPct} decimals={1} duration={900} />%</p>
          <p className="text-xs text-mauve-500 mt-1">{headlineMetrics.verifiedFanConversionRaw} fans</p>
        </InteractiveCard>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main column with tabs */}
        <div className="lg:col-span-2">
          {/* Tab bar */}
          <div className="surface p-1 mb-5 flex gap-1">
            {TABS.map((tab, i) => (
              <button
                key={tab}
                onClick={() => setActiveTab(i)}
                className={`tab-btn ${activeTab === i ? "tab-btn-active" : "tab-btn-idle"}`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Tab: Funding Pools */}
          {activeTab === 0 && (
            <div>
              {pools.length === 0 ? (
                <div className="card text-mauve-500 text-center py-10">
                  No funding pools for this match yet.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {pools.map(({ id: poolId, pool }) => (
                    <PoolCard
                      key={poolId}
                      poolId={poolId}
                      pool={pool}
                      userStake={userStakes[poolId]}
                      premiumOnly={Boolean(premiumPools[poolId])}
                      userHasTicket={userHasTicket}
                      momentumBps={momentumBps}
                      onStaked={load}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: Tickets */}
          {activeTab === 1 && (
            <TicketShop
              matchId={id}
              teamA={match.teamA}
              teamB={match.teamB}
            />
          )}

          {/* Tab: Direct Donations */}
          {activeTab === 2 && (
            <TipPlayer
              matchId={id}
              pools={pools}
              matchStatus={match.status}
              userHasTicket={userHasTicket}
              onUpdated={load}
            />
          )}
        </div>

        {/* Right column */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          <LiveMatchTracker liveState={liveState} />
          <EventFeed matchId={id} />
          <JudgeModePanel
            matchId={id}
            momentumBps={momentumBps}
            pools={pools}
          />

          <div className="card">
            <h3 className="font-display font-semibold text-white mb-2 text-sm">
              On WireFluid
            </h3>
            <p className="text-xs text-mauve-400 leading-relaxed">
              Every action here is auditable on-chain: contributions, ticketing,
              routed donations, allocation updates, and final disbursement settlement.
            </p>
            {process.env.NEXT_PUBLIC_EXPLORER_URL && (
              <a
                href={process.env.NEXT_PUBLIC_EXPLORER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-3 text-xs text-mauve-400 hover:text-mauve-200 underline"
              >
                Open WireScan ↗
              </a>
            )}
          </div>

          {process.env.NEXT_PUBLIC_FAUCET_URL && (
            <div className="card">
              <h3 className="font-display font-semibold text-white mb-1 text-sm">
                Need testnet ETH?
              </h3>
              <a
                href={process.env.NEXT_PUBLIC_FAUCET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-mauve-400 hover:text-mauve-200 underline"
              >
                WireFluid Faucet ↗
              </a>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
