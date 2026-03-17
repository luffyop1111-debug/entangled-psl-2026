import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { ethers } from "ethers";
import { getMarketContract, getWalletSigner, POOL_STATUS } from "../lib/contract";
import InteractiveCard from "./InteractiveCard";

const STATUS_BADGE = {
  Open:        "bg-green-900/40 text-green-300 border-green-700/40",
  Triggered:   "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  Distributed: "bg-mauve-900/40 text-mauve-400 border-mauve-700/40",
  Refunded:    "bg-red-900/40 text-red-400 border-red-700/40",
};

export default function PoolCard({
  poolId,
  pool,
  userStake,
  onStaked,
  premiumOnly = false,
  userHasTicket = false,
  momentumBps = 10000,
}) {
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState(null);
  const [error, setError] = useState(null);

  const { isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();

  const statusLabel = POOL_STATUS[pool.status] ?? "Unknown";
  const totalEth    = ethers.formatEther(pool.totalStaked);
  const myEth       = userStake ? ethers.formatEther(userStake) : "0";
  const isOpen      = pool.status === 0;
  const isLocked    = premiumOnly && !userHasTicket;
  const multiplierX = (Number(momentumBps || 10000) / 10000).toFixed(2);

  async function handleStake() {
    if (!walletClient || !amount) return;
    setError(null);
    setLoading(true);
    setTxHash(null);
    try {
      const signer   = await getWalletSigner(walletClient);
      const contract = getMarketContract(signer);
      const tx = await contract.stake(poolId, {
        value: ethers.parseEther(amount),
      });
      setTxHash(tx.hash);
      await tx.wait();
      setAmount("");
      onStaked?.();
    } catch (e) {
      setError(e.reason || e.message || "Transaction failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <InteractiveCard className="card animate-slide-up" style={{ animationDelay: `${(Number(poolId) % 8) * 65}ms` }}>
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mauve-300/70 to-transparent opacity-80" />
      {/* Header */}
      <div className="flex items-start justify-between mb-2">
        <span className={`tag border ${STATUS_BADGE[statusLabel]}`}>{statusLabel}</span>
        <span className="text-xs text-mauve-500">#{poolId}</span>
      </div>

      <h3 className="font-display font-semibold text-white text-base mb-0.5">{pool.name}</h3>
      <p className="text-xs text-mauve-400 mb-2">📍 {pool.city}</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {premiumOnly && (
          <span className="tag border border-amber-700/40 bg-amber-900/30 text-amber-300">
            Verified Fan Pool
          </span>
        )}
        <span className="tag border border-mauve-700/40 bg-mauve-900/30 text-mauve-300">
          Allocation weight {multiplierX}x
        </span>
      </div>

      <div className="mb-4">
        <div className="flex justify-between text-[11px] text-mauve-500 mb-1">
          <span>Program allocation weight</span>
          <span>{multiplierX}x</span>
        </div>
        <div className="h-2 rounded-full bg-mauve-950/80 border border-mauve-800/50 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-mauve-500 via-rose-soft to-mauve-300 animate-glow-breathe"
            style={{ width: `${Math.min(100, Math.max(30, Number(multiplierX) * 40))}%` }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <p className="stat-label">Total Pledged</p>
          <p className="stat-value">{parseFloat(totalEth).toFixed(4)} ETH</p>
        </div>
        <div>
          <p className="stat-label">Your Pledge</p>
          <p className="stat-value">{parseFloat(myEth).toFixed(4)} ETH</p>
        </div>
      </div>

      {/* Beneficiary */}
      <p className="text-xs text-mauve-500 mb-4 truncate">
        Beneficiary: <span className="text-mauve-300">{pool.beneficiary}</span>
      </p>

      {/* Pledge form */}
      {isOpen && isConnected && (
        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            step="0.001"
            placeholder="0.01 ETH"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="flex-1 bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2
                       text-sm text-white placeholder-mauve-600 outline-none
                       focus:border-mauve-500 focus:ring-2 focus:ring-mauve-500/25 transition-all"
          />
          <button
            onClick={handleStake}
            disabled={loading || !amount || isLocked}
            className="btn-primary text-sm px-4"
          >
            {loading ? "…" : "Pledge"}
          </button>
        </div>
      )}

      {isConnected && isLocked && (
        <p className="text-xs text-amber-300 mt-2">
          Buy a verified match ticket to unlock this premium pool.
        </p>
      )}

      {!isConnected && isOpen && (
        <p className="text-xs text-mauve-500 mt-2">Connect wallet to pledge to this program</p>
      )}

      {/* Feedback */}
      {txHash && (
        <p className="text-xs text-green-400 mt-2">
          ✔{" "}
          {process.env.NEXT_PUBLIC_EXPLORER_URL ? (
            <a
              href={`${process.env.NEXT_PUBLIC_EXPLORER_URL}/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-green-300 break-all"
            >
              View on WireScan ↗
            </a>
          ) : (
            <span className="break-all">{txHash}</span>
          )}
        </p>
      )}
      {error && (
        <p className="text-xs text-red-400 mt-2">{error}</p>
      )}
    </InteractiveCard>
  );
}
