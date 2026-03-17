import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { useAccount, useWalletClient } from "wagmi";
import { getTicketContract, getWalletSigner, hasForcedVerifiedTicket, TICKET_ADDRESS } from "../lib/contract";
import InteractiveCard from "./InteractiveCard";
import TeamLogo from "./TeamLogo";
import { getTeamBranding } from "../lib/teamBranding";

const CATEGORY_STYLES = {
  "Gold Stand":   "from-yellow-900/35 via-amber-900/30 to-yellow-950/65 border-yellow-600/40",
  "Silver Stand": "from-slate-700/35 via-slate-800/25 to-slate-900/65 border-slate-500/40",
  "General":      "from-mauve-900/35 via-mauve-800/25 to-mauve-950/65 border-mauve-700/45",
};

export default function TicketShop({ matchId, teamA, teamB }) {
  const forceVerifiedTicket = hasForcedVerifiedTicket();
  const teamABranding = getTeamBranding(teamA);
  const teamBBranding = getTeamBranding(teamB);
  const [categories,    setCategories]    = useState([]);
  const [userHasTicket, setUserHasTicket] = useState(false);
  const [txStates,      setTxStates]      = useState({});
  const [loading,       setLoading]       = useState(true);

  const { address, isConnected } = useAccount();
  const { data: walletClient }   = useWalletClient();

  useEffect(() => { load(); }, [matchId, address]);

  async function load() {
    if (forceVerifiedTicket) {
      setUserHasTicket(true);
      setLoading(false);
      return;
    }

    if (!TICKET_ADDRESS) { setLoading(false); return; }
    try {
      const provider = new ethers.JsonRpcProvider(
        process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545"
      );
      const contract = getTicketContract(provider);
      const count    = Number(await contract.categoryCount());

      const allCats = await Promise.all(
        Array.from({ length: count }, (_, i) => contract.categories(i))
      );

      const matchCats = allCats
        .map((cat, i) => ({ id: i, ...cat }))
        .filter(cat => Number(cat.matchId) === Number(matchId) && cat.active);

      if (address) {
        const has = await contract.hasTicket(matchId, address);
        setUserHasTicket(has);
      }

      setCategories(matchCats);
    } catch (e) {
      console.error("TicketShop:", e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleBuy(categoryId, price) {
    if (!walletClient) return;
    setTxStates(s => ({ ...s, [categoryId]: { loading: true, tx: null, error: null } }));
    try {
      const signer   = await getWalletSigner(walletClient);
      const contract = getTicketContract(signer);
      const tx       = await contract.buyTicket(categoryId, { value: price });
      const receipt  = await tx.wait();

      try {
        await fetch(`${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/events/proof`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId: Number(matchId),
            type: "TICKET",
            txHash: receipt.hash,
          }),
        });
      } catch {
        // Proof wall logging is best-effort only.
      }

      setTxStates(s => ({ ...s, [categoryId]: { loading: false, tx: receipt.hash } }));
      setUserHasTicket(true);
      load();
    } catch (e) {
      setTxStates(s => ({
        ...s,
        [categoryId]: { loading: false, error: e.reason || e.message },
      }));
    }
  }

  const explorerUrl = process.env.NEXT_PUBLIC_EXPLORER_URL;

  if (!TICKET_ADDRESS) return null;

  return (
    <div>
      <h2 className="font-display font-semibold text-white mb-1 flex items-center gap-2">
        🎟️ Match Tickets
        {userHasTicket && (
          <span className="text-green-400 text-sm font-normal">✔ You hold a verified ticket</span>
        )}
      </h2>
      <div className="mb-3 flex items-center gap-2.5">
        {teamABranding ? <TeamLogo url={teamABranding.logo} mark={teamABranding.mark} accent={teamABranding.accent} alt={`${teamA} logo`} size={34} padding={4} /> : null}
        {teamBBranding ? <TeamLogo url={teamBBranding.logo} mark={teamBBranding.mark} accent={teamBBranding.accent} alt={`${teamB} logo`} size={34} padding={4} /> : null}
      </div>
      <p className="text-xs text-mauve-500 mb-4">
        {teamA} vs {teamB} · Verifiable ticket ownership and provenance with on-chain proof.
      </p>

      {loading ? (
        <div className="grid sm:grid-cols-3 gap-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="card h-32 animate-pulse bg-mauve-900/20" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="card text-mauve-500 text-center py-8 text-sm">
          {forceVerifiedTicket ? "Verified ticket override is active for local testing." : "No tickets available for this match yet."}
        </div>
      ) : (
        <div className="grid sm:grid-cols-3 gap-3">
          {categories.map(cat => {
            const state    = txStates[cat.id] || {};
            const priceEth = ethers.formatEther(cat.price);
            const soldOut  = Number(cat.minted) >= Number(cat.maxSupply);
            const style    = CATEGORY_STYLES[cat.name] || CATEGORY_STYLES["General"];

            return (
              <InteractiveCard
                key={cat.id}
                className={`card bg-gradient-to-b ${style} animate-slide-up hover:-translate-y-1`}
                style={{ animationDelay: `${(cat.id % 6) * 70}ms` }}
              >
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-60" />
                <div className="flex items-center justify-between mb-2">
                  <span className="font-display font-bold text-white text-sm">{cat.name}</span>
                  {soldOut && (
                    <span className="tag text-red-400 border-red-800/40">Sold out</span>
                  )}
                </div>
                <p className="stat-value mb-1">{parseFloat(priceEth).toFixed(4)} ETH</p>
                <p className="text-xs text-mauve-500 mb-3">
                  {Number(cat.minted)}/{Number(cat.maxSupply)} sold
                </p>

                <div className="h-1.5 rounded-full bg-mauve-950/80 border border-mauve-800/50 overflow-hidden mb-3">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-mauve-500 via-rose-soft to-mauve-300"
                    style={{ width: `${Math.min(100, (Number(cat.minted) / Math.max(1, Number(cat.maxSupply))) * 100)}%` }}
                  />
                </div>

                {!soldOut && !userHasTicket && isConnected && !forceVerifiedTicket && (
                  <button
                    onClick={() => handleBuy(cat.id, cat.price)}
                    disabled={state.loading}
                    className="btn-primary w-full text-xs py-2"
                  >
                    {state.loading ? "Processing…" : "Buy Ticket"}
                  </button>
                )}
                {!isConnected && !soldOut && (
                  <p className="text-xs text-mauve-600">Connect wallet to buy</p>
                )}
                {forceVerifiedTicket && (
                  <p className="text-xs text-green-400 mt-2">Local verified ticket override enabled.</p>
                )}

                {state.tx && (
                  <p className="text-xs text-green-400 mt-2">
                    ✔{" "}
                    {explorerUrl ? (
                      <a
                        href={`${explorerUrl}/tx/${state.tx}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-green-300"
                      >
                        View on WireScan ↗
                      </a>
                    ) : (
                      <span className="break-all">{state.tx}</span>
                    )}
                  </p>
                )}
                {state.error && (
                  <p className="text-xs text-red-400 mt-2">{state.error}</p>
                )}
              </InteractiveCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
