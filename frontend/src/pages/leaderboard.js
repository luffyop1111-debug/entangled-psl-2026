import { useEffect, useState } from "react";
import { ethers } from "ethers";
import Layout from "../components/Layout";
import TeamLogo from "../components/TeamLogo";
import { getMarketContract, BADGE_TIER, TIER_COLORS } from "../lib/contract";
import { PSL_MAIN_LOGO } from "../lib/teamBranding";

export default function LeaderboardPage() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLeaderboard();
  }, []);

  async function loadLeaderboard() {
    try {
      const rpc      = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
      const provider = new ethers.JsonRpcProvider(rpc);
      const contract = getMarketContract(provider);

      // Listen to all past Staked events to collect unique stakers
      const filter = contract.filters.Staked();
      const events = await contract.queryFilter(filter, 0, "latest");

      const stakers = [...new Set(events.map(e => e.args.staker))];
      const rows = [];
      for (const staker of stakers) {
        const pts = Number(await contract.getPoints(staker));
        rows.push({ staker, pts });
      }

      rows.sort((a, b) => b.pts - a.pts);
      setEntries(rows);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }

  function tier(pts) {
    if (pts >= 1000) return 3;
    if (pts >= 200)  return 2;
    if (pts >= 50)   return 1;
    if (pts >= 10)   return 0;
    return null;
  }

  return (
    <Layout title="Contributors · PSL Impact Platform">
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-3">
          <TeamLogo url={PSL_MAIN_LOGO} mark="PSL" accent="rgba(57, 255, 20, 0.4)" glowColor="rgba(57, 255, 20, 0.4)" alt="PSL logo" size={44} rounded="xl" padding={4} />
          <span className="text-xs uppercase tracking-[0.28em] text-[#39FF14]">Verified Contributor Board</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-white">Contributor Directory</h1>
        <p className="text-sm text-mauve-400 mt-1">
          Verified contributors ranked by on-chain participation points.
        </p>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-2">
            {[1,2,3,4,5].map(i => (
              <div key={i} className="h-10 bg-mauve-900/30 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <p className="text-mauve-500 text-center py-12">No contributors yet — be the first to support a program pool.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-mauve-800/50">
                <th className="text-left py-2 px-3 stat-label">#</th>
                <th className="text-left py-2 px-3 stat-label">Address</th>
                <th className="text-right py-2 px-3 stat-label">Points</th>
                <th className="text-right py-2 px-3 stat-label">Tier</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(({ staker, pts }, i) => {
                const t = tier(pts);
                return (
                  <tr key={staker} className="border-b border-mauve-900/40 hover:bg-mauve-900/20 transition-colors">
                    <td className="py-3 px-3 text-mauve-500">{i + 1}</td>
                    <td className="py-3 px-3 font-mono text-mauve-200">
                      {staker.slice(0, 8)}…{staker.slice(-6)}
                    </td>
                    <td className="py-3 px-3 text-white font-semibold text-right">{pts}</td>
                    <td className={`py-3 px-3 text-right font-semibold ${t !== null ? TIER_COLORS[t] : "text-mauve-600"}`}>
                      {t !== null ? BADGE_TIER[t] : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
