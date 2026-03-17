import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { useAccount, useWalletClient } from "wagmi";
import { encodeId, getMarketContract, getWalletSigner } from "../lib/contract";

// Preset players — set wallet addresses in .env.local
// NEXT_PUBLIC_PLAYER_* = actual WireFluid wallet addresses
const PRESET_PLAYERS = [
  { name: "Babar Azam",     emoji: "🏏", key: "BABAR"   },
  { name: "Shaheen Afridi", emoji: "🎯", key: "SHAHEEN" },
  { name: "Fakhar Zaman",   emoji: "⚡", key: "FAKHAR"  },
  { name: "Imad Wasim",     emoji: "🌀", key: "IMAD"    },
];

function getPlayerAddress(key) {
  if (typeof window === "undefined") return "";
  return process.env[`NEXT_PUBLIC_PLAYER_${key}`] || "";
}

export default function TipPlayer({
  matchId,
  pools = [],
  matchStatus = 0,
  userHasTicket = false,
  onUpdated,
}) {
  const [selected, setSelected] = useState("");
  const [custom,   setCustom]   = useState("");
  const [amount,   setAmount]   = useState("");
  const [routePct, setRoutePct] = useState("0");
  const [routePoolId, setRoutePoolId] = useState("");
  const [voteOption, setVoteOption] = useState("Community Nets");
  const [voteLoading, setVoteLoading] = useState(false);
  const [voteTx, setVoteTx] = useState(null);
  const [voteError, setVoteError] = useState(null);
  const [loading,  setLoading]  = useState(false);
  const [tx,       setTx]       = useState(null);
  const [error,    setError]    = useState(null);

  const { address, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();

  const players = useMemo(() => PRESET_PLAYERS.map((player) => ({
    ...player,
    address: getPlayerAddress(player.key),
    kind: "player",
  })).filter((player) => player.address), []);

  const programRecipients = useMemo(() => {
    const seen = new Set();
    return pools
      .filter(({ pool }) => ethers.isAddress(pool.beneficiary))
      .map(({ id, pool }) => ({
        key: `program-${id}`,
        name: pool.name,
        emoji: "🏟️",
        address: pool.beneficiary,
        subtitle: `${pool.city} program wallet`,
        poolId: String(id),
        kind: "program",
      }))
      .filter((recipient) => {
        const dedupeKey = `${recipient.address.toLowerCase()}-${recipient.poolId}`;
        if (seen.has(dedupeKey)) return false;
        seen.add(dedupeKey);
        return true;
      });
  }, [pools]);

  const recipients = useMemo(() => ([
    ...players.map((player) => ({
      key: player.key,
      name: player.name,
      emoji: player.emoji,
      address: player.address,
      subtitle: "Player wallet",
      kind: player.kind,
    })),
    ...programRecipients,
  ]), [players, programRecipients]);

  const selectedRecipient = recipients.find((recipient) => recipient.key === selected) || null;
  const targetAddress = selected === "custom"
    ? custom.trim()
    : selectedRecipient?.address || "";

  const numericAmount = Number(amount || 0);
  const normalizedRoutePct = Math.min(100, Math.max(0, Number(routePct || 0)));
  const directPct = 100 - normalizedRoutePct;
  const directAmount = numericAmount > 0 ? (numericAmount * directPct) / 100 : 0;
  const routedAmount = numericAmount > 0 ? (numericAmount * normalizedRoutePct) / 100 : 0;
  const selectedPoolEntry = pools.find(({ id }) => String(id) === String(routePoolId)) || null;
  const selectedPool = selectedPoolEntry?.pool || null;

  const validTarget = ethers.isAddress(targetAddress);

  useEffect(() => {
    if (selected) return;
    if (recipients.length > 0) {
      setSelected(recipients[0].key);
      return;
    }
    setSelected("custom");
  }, [recipients, selected]);

  useEffect(() => {
    if (normalizedRoutePct <= 0 || routePoolId || pools.length === 0) return;
    setRoutePoolId(String(pools[0].id));
  }, [normalizedRoutePct, routePoolId, pools]);

  async function handleTip() {
    if (!walletClient || !targetAddress || !amount || !validTarget) return;
    setLoading(true);
    setTx(null);
    setError(null);
    try {
      const signer   = await getWalletSigner(walletClient);
      const contract = getMarketContract(signer);

      const pct = normalizedRoutePct;
      const routeBps = Math.floor(pct * 100);
      const totalWei = ethers.parseEther(amount);
      const impactWei = routeBps > 0
        ? (totalWei * BigInt(routeBps)) / 10000n
        : 0n;
      let txn;

      if (routeBps > 0) {
        if (!routePoolId) {
          throw new Error("Pick a program pool for routed donations");
        }
        txn = await contract.tipPlayerWithImpact(
          targetAddress,
          matchId,
          routePoolId,
          routeBps,
          { value: totalWei }
        );
      } else {
        txn = await contract.tipPlayer(targetAddress, matchId, {
          value: totalWei,
        });
      }

      const receipt = await txn.wait();

      try {
        await fetch(`${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/events/proof`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId: Number(matchId),
            type: Number(routePct || 0) > 0 ? "TIP+IMPACT" : "TIP",
            poolId: Number(routePct || 0) > 0 ? Number(routePoolId) : undefined,
            fan: address || undefined,
            impactWei: Number(routePct || 0) > 0 ? impactWei.toString() : "0",
            txHash: receipt.hash,
          }),
        });
      } catch {
        // Proof wall logging is best-effort only.
      }

      setTx(receipt.hash);
      setAmount("");
      onUpdated?.();
    } catch (e) {
      setError(e.reason || e.message || "Transaction failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVote() {
    if (!walletClient || !voteOption) return;
    setVoteLoading(true);
    setVoteError(null);
    setVoteTx(null);
    try {
      const signer = await getWalletSigner(walletClient);
      const contract = getMarketContract(signer);
      const txn = await contract.castGovernanceVote(matchId, encodeId(voteOption));
      const receipt = await txn.wait();
      setVoteTx(receipt.hash);
      onUpdated?.();
    } catch (e) {
      setVoteError(e.reason || e.message || "Vote failed");
    } finally {
      setVoteLoading(false);
    }
  }

  const explorerUrl = process.env.NEXT_PUBLIC_EXPLORER_URL;

  return (
    <div>
      <h2 className="font-display font-semibold text-white mb-1">💸 Direct Donations (Optional)</h2>
      <p className="text-xs text-mauve-500 mb-4">
        Send funds straight to a player or a program wallet, and optionally route part of the same transaction into a tracked funding pool.
      </p>

      <div className="card mb-4 bg-mauve-900/20">
        <p className="text-xs text-mauve-300 leading-relaxed">
          Verified fan utility: ticket holders receive recognition points and unlock verified-fan-only pools.
          {" "}
          <span className={userHasTicket ? "text-green-300" : "text-amber-300"}>
            {userHasTicket ? "Ticket verified for this match." : "No verified ticket detected yet."}
          </span>
        </p>
      </div>

      <div className="card mb-4 bg-mauve-950/35 border border-mauve-700/35">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#39FF14] mb-2">Funds Routing</p>
        <div className="space-y-1.5 text-xs text-mauve-300">
          <p>
            Direct transfer: <span className="text-white">{directAmount.toFixed(4)} ETH</span>
            {validTarget ? ` to ${targetAddress}` : " to the selected recipient wallet"}
          </p>
          <p>
            Routed pool amount: <span className="text-white">{routedAmount.toFixed(4)} ETH</span>
            {selectedPool ? ` held in pool ${selectedPool.name}` : " held in the selected funding pool"}
          </p>
          <p>
            Pool settlement: <span className="text-white">98%</span> of pooled funds go to the pool beneficiary and <span className="text-white">2%</span> go to the platform admin wallet when the oracle settles the pool.
          </p>
          {selectedPool && (
            <p>
              Current pool beneficiary: <span className="text-white break-all">{selectedPool.beneficiary}</span>
            </p>
          )}
        </div>
      </div>

      {/* Player grid */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        {recipients.map((recipient) => (
          <button
            key={recipient.key}
            onClick={() => setSelected(recipient.key)}
            className={`card text-center py-3 cursor-pointer transition-all text-left
              ${selected === recipient.key
                ? "border-mauve-500 bg-mauve-800/50"
                : "hover:border-mauve-600/60"}`}
          >
            <span className="text-xl block mb-0.5">{recipient.emoji}</span>
            <span className="text-xs text-white font-semibold">{recipient.name}</span>
            <span className="text-[11px] text-mauve-400">{recipient.subtitle}</span>
          </button>
        ))}
        <button
          onClick={() => setSelected("custom")}
          className={`card text-center py-3 cursor-pointer transition-all
            ${selected === "custom"
              ? "border-mauve-500 bg-mauve-800/50"
              : "hover:border-mauve-600/60"}`}
        >
          <span className="text-xl block mb-0.5">✏️</span>
          <span className="text-xs text-white font-semibold">Custom</span>
        </button>
      </div>

      {recipients.length === 0 && (
        <p className="text-xs text-amber-300 mb-3">
          No preset player wallets are configured. Enter a recipient wallet manually or use a funding pool above.
        </p>
      )}

      {/* Custom address */}
      {selected === "custom" && (
        <input
          className="w-full bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2
                     text-sm text-white placeholder-mauve-600 outline-none
                     focus:border-mauve-500 transition-colors mb-3"
          placeholder="0x… player wallet on WireFluid"
          value={custom}
          onChange={e => setCustom(e.target.value)}
        />
      )}

      {/* Amount + send */}
      {selected && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              step="0.001"
              placeholder="0.01 ETH"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="flex-1 bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2
                        text-sm text-white placeholder-mauve-600 outline-none
                        focus:border-mauve-500 transition-colors"
            />
            <button
              onClick={handleTip}
              disabled={loading || !amount || !validTarget || !isConnected}
              className="btn-primary text-sm px-4"
            >
              {loading ? "…" : "Send Donation"}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-mauve-400 mb-1">Route to cricket program (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="5"
                value={routePct}
                onChange={(e) => setRoutePct(e.target.value)}
                className="w-full bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-mauve-400 mb-1">Program pool</label>
              <select
                value={routePoolId}
                onChange={(e) => setRoutePoolId(e.target.value)}
                className="w-full bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="">Select pool</option>
                {pools.map(({ id, pool }) => (
                  <option key={id} value={id}>{pool.name}</option>
                ))}
              </select>
            </div>
          </div>

          {selectedRecipient && selectedRecipient.kind === "program" && normalizedRoutePct === 0 && (
            <p className="text-xs text-mauve-400">
              This selection sends the donation directly to the program wallet shown above. If you want the transfer tracked inside a pool first, set a routed percentage greater than 0.
            </p>
          )}
        </div>
      )}

      {!isConnected && (
        <p className="text-xs text-mauve-600 mt-2">Connect wallet to donate</p>
      )}

      {isConnected && !validTarget && selected && (
        <p className="text-xs text-amber-300 mt-2">Choose a valid recipient wallet before sending.</p>
      )}

      {tx && (
        <p className="text-xs text-green-400 mt-2">
          ✔{" "}
          {explorerUrl ? (
            <a
              href={`${explorerUrl}/tx/${tx}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-green-300"
            >
              View on WireScan ↗
            </a>
          ) : (
            <span className="break-all">{tx}</span>
          )}
        </p>
      )}
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}

      <div className="mt-6 border-t border-mauve-800/40 pt-4">
        <h3 className="font-display font-semibold text-white mb-2 text-sm">Post-Match Governance Vote</h3>
        <p className="text-xs text-mauve-500 mb-2">
          Open after match completion. Verified ticket holders vote with 2x weight.
        </p>
        <div className="flex gap-2">
          <select
            value={voteOption}
            onChange={(e) => setVoteOption(e.target.value)}
            className="flex-1 bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2 text-sm text-white"
          >
            {[
              "Community Nets",
              "Girls Academy Kits",
              "Ground Lights Upgrade",
            ].map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
          <button
            onClick={handleVote}
            disabled={!isConnected || Number(matchStatus) !== 2 || voteLoading}
            className="btn-primary text-sm px-4"
          >
            {voteLoading ? "…" : "Vote"}
          </button>
        </div>
        {voteTx && (
          <p className="text-xs text-green-400 mt-2">
            ✔ Governance vote submitted
          </p>
        )}
        {voteError && <p className="text-xs text-red-400 mt-2">{voteError}</p>}
      </div>
    </div>
  );
}
