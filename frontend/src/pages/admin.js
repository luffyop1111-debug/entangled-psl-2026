import { useState } from "react";
import { ethers } from "ethers";
import { useAccount, useWalletClient } from "wagmi";
import Layout from "../components/Layout";
import ConnectWallet from "../components/ConnectWallet";
import TeamLogo from "../components/TeamLogo";
import { encodeId, getMarketContract, getTicketContract, getWalletSigner } from "../lib/contract";
import { PSL_MAIN_LOGO, TEAM_LOGOS } from "../lib/teamBranding";

export default function AdminPage() {
  const { address, isConnected } = useAccount();
  const { data: walletClient }   = useWalletClient();

  // ── Match form ────────────────────────────────────────────────────────────
  const [matchForm, setMatchForm] = useState({
    teamA: "", teamB: "", venue: "", kickoff: "",
  });

  // ── Pool form ─────────────────────────────────────────────────────────────
  const [poolForm, setPoolForm] = useState({
    matchId: "", name: "", city: "", beneficiary: "",
  });

  // ── Ticket category form ─────────────────────────────────────────────────
  const [ticketForm, setTicketForm] = useState({
    matchId: "", name: "Gold Stand", price: "", maxSupply: "",
  });

  // ── Event trigger form ───────────────────────────────────────────────────
  const [eventForm, setEventForm] = useState({
    poolId: "", eventType: "SIX",
  });

  const [momentumForm, setMomentumForm] = useState({
    poolId: "", eventType: "WICKET_POWERPLAY", multiplier: "14000",
  });

  const [premiumForm, setPremiumForm] = useState({
    poolId: "", premiumOnly: true,
  });

  const [ticketConfig, setTicketConfig] = useState({
    ticketAddress: "", boostBps: "12000",
  });

  // ── Feedback state ────────────────────────────────────────────────────────
  const [status, setStatus] = useState({});

  async function getSigner() {
    return getWalletSigner(walletClient);
  }

  async function runTx(key, fn) {
    setStatus(s => ({ ...s, [key]: { loading: true, tx: null, error: null } }));
    try {
      const signer   = await getSigner();
      const contract = getMarketContract(signer);
      const tx       = await fn(contract);
      const receipt  = await tx.wait();
      setStatus(s => ({ ...s, [key]: { loading: false, tx: receipt.hash, error: null } }));
    } catch (e) {
      setStatus(s => ({ ...s, [key]: { loading: false, tx: null, error: e.reason || e.message } }));
    }
  }

  async function handleCreateMatch(e) {
    e.preventDefault();
    const kickoffTs = Math.floor(new Date(matchForm.kickoff).getTime() / 1000);
    await runTx("match", c =>
      c.createMatch(matchForm.teamA, matchForm.teamB, matchForm.venue, kickoffTs)
    );
  }

  async function handleCreatePool(e) {
    e.preventDefault();
    await runTx("pool", c =>
      c.createPool(poolForm.matchId, poolForm.name, poolForm.city, poolForm.beneficiary)
    );
  }

  async function handleActivateMatch(matchId) {
    await runTx("activate_" + matchId, c => c.activateMatch(matchId));
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    await runTx("ticket", async () => {
      const signer  = await getSigner();
      const contract = getTicketContract(signer);
      return contract.createCategory(
        ticketForm.matchId,
        ticketForm.name,
        ethers.parseEther(ticketForm.price),
        ticketForm.maxSupply
      );
    });
  }

  async function handleTriggerEvent(e) {
    e.preventDefault();
    await runTx("event", c =>
      c.triggerEvent(eventForm.poolId, encodeId(eventForm.eventType))
    );
  }

  async function handleTriggerMomentum(e) {
    e.preventDefault();
    await runTx("momentum", c =>
      c.triggerEventWithMomentum(
        momentumForm.poolId,
        encodeId(momentumForm.eventType),
        momentumForm.multiplier
      )
    );
  }

  async function handleSetPremium(e) {
    e.preventDefault();
    await runTx("premium", c =>
      c.setPoolPremiumOnly(premiumForm.poolId, premiumForm.premiumOnly)
    );
  }

  async function handleTicketConfig(e) {
    e.preventDefault();
    await runTx("ticketcfg", async (c) => {
      if (ticketConfig.ticketAddress && ethers.isAddress(ticketConfig.ticketAddress)) {
        await (await c.setTicketContract(ticketConfig.ticketAddress)).wait();
      }
      return c.setTicketBoostBps(ticketConfig.boostBps);
    });
  }

  const inputCls = "w-full bg-mauve-900/40 border border-mauve-700/50 rounded-xl px-3 py-2 text-sm text-white placeholder-mauve-600 outline-none focus:border-mauve-500 transition-colors";
  const labelCls = "block text-xs text-mauve-400 mb-1 font-medium";

  function TxFeedback({ k }) {
    const s = status[k];
    if (!s) return null;
    if (s.loading) return <p className="text-xs text-mauve-400 mt-2">Submitting…</p>;
    if (s.error)   return <p className="text-xs text-red-400 mt-2">{s.error}</p>;
    if (s.tx)      return (
      <p className="text-xs text-green-400 mt-2 break-all">
        ✔ On-chain proof: {s.tx}
      </p>
    );
    return null;
  }

  if (!isConnected) {
    return (
      <Layout title="Admin · PSL Impact Platform">
        <div className="card max-w-sm mx-auto text-center py-12 mt-8">
          <p className="text-mauve-400 mb-4">Connect your wallet to access the admin panel.</p>
          <ConnectWallet />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Admin · PSL Impact Platform">
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-3">
          <TeamLogo url={PSL_MAIN_LOGO} mark="PSL" accent="rgba(57, 255, 20, 0.4)" glowColor="rgba(57, 255, 20, 0.4)" alt="PSL logo" size={44} rounded="xl" padding={4} />
          <span className="text-xs uppercase tracking-[0.28em] text-[#39FF14]">Broadcast Control Surface</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-white">Submission Control Room</h1>
        <p className="text-sm text-mauve-400 mt-1">
          Configure verified ticketing and funding campaigns, trigger milestone disbursements, and collect transaction proofs.
        </p>
        <p className="text-xs text-mauve-500 mt-1 break-all">
          Connected as <span className="text-mauve-300">{address}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {TEAM_LOGOS.map((team) => (
            <TeamLogo key={team.name} url={team.logo} mark={team.mark} accent={team.accent} alt={`${team.name} logo`} size={36} padding={4} />
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Create Match */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Create Match</h2>
          <form onSubmit={handleCreateMatch} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Team A</label>
              <input className={inputCls} placeholder="Lahore Qalandars" value={matchForm.teamA}
                onChange={e => setMatchForm(f => ({ ...f, teamA: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Team B</label>
              <input className={inputCls} placeholder="Karachi Kings" value={matchForm.teamB}
                onChange={e => setMatchForm(f => ({ ...f, teamB: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Venue</label>
              <input className={inputCls} placeholder="Gaddafi Stadium, Lahore" value={matchForm.venue}
                onChange={e => setMatchForm(f => ({ ...f, venue: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Kickoff (local time)</label>
              <input type="datetime-local" className={inputCls} value={matchForm.kickoff}
                onChange={e => setMatchForm(f => ({ ...f, kickoff: e.target.value }))} required />
            </div>
            <button type="submit" disabled={status.match?.loading} className="btn-primary">
              {status.match?.loading ? "Creating…" : "Create Match"}
            </button>
            <TxFeedback k="match" />
          </form>
        </div>

        {/* Create Pool */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Create Funding Pool</h2>
          <form onSubmit={handleCreatePool} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Match ID</label>
              <input className={inputCls} placeholder="0" type="number" value={poolForm.matchId}
                onChange={e => setPoolForm(f => ({ ...f, matchId: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Program Name</label>
              <input className={inputCls} placeholder="Girls Cricket Kits – Lahore" value={poolForm.name}
                onChange={e => setPoolForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>City</label>
              <input className={inputCls} placeholder="Lahore" value={poolForm.city}
                onChange={e => setPoolForm(f => ({ ...f, city: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Beneficiary Address</label>
              <input className={inputCls} placeholder="0x…" value={poolForm.beneficiary}
                onChange={e => setPoolForm(f => ({ ...f, beneficiary: e.target.value }))} required />
            </div>
            <button type="submit" disabled={status.pool?.loading} className="btn-primary">
              {status.pool?.loading ? "Creating…" : "Create Pool"}
            </button>
            <TxFeedback k="pool" />
          </form>
        </div>

        {/* Trigger Event */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Trigger Match Event (Oracle Attested)</h2>
          <form onSubmit={handleTriggerEvent} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Pool ID</label>
              <input className={inputCls} placeholder="0" type="number" value={eventForm.poolId}
                onChange={e => setEventForm(f => ({ ...f, poolId: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Event Type</label>
              <select
                className={inputCls}
                value={eventForm.eventType}
                onChange={e => setEventForm(f => ({ ...f, eventType: e.target.value }))}
              >
                {["SIX", "WICKET", "FIFTY", "HUNDRED", "WIN", "WICKET_POWERPLAY", "SIX_DEATH", "SUPER_OVER"].map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={status.event?.loading} className="btn-primary">
              {status.event?.loading ? "Triggering…" : "Trigger Event + Settle Disbursement"}
            </button>
            <TxFeedback k="event" />
          </form>
        </div>

        {/* Trigger with custom allocation weight */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Trigger Event + Allocation Weight Update</h2>
          <form onSubmit={handleTriggerMomentum} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Pool ID</label>
              <input className={inputCls} placeholder="0" type="number" value={momentumForm.poolId}
                onChange={e => setMomentumForm(f => ({ ...f, poolId: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Event Type</label>
              <select className={inputCls} value={momentumForm.eventType}
                onChange={e => setMomentumForm(f => ({ ...f, eventType: e.target.value }))}>
                {["WICKET_POWERPLAY", "SIX_DEATH", "SUPER_OVER", "CUSTOM"].map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Allocation Weight (BPS)</label>
              <input className={inputCls} placeholder="14000" type="number" value={momentumForm.multiplier}
                onChange={e => setMomentumForm(f => ({ ...f, multiplier: e.target.value }))} required />
            </div>
            <button type="submit" disabled={status.momentum?.loading} className="btn-primary">
              {status.momentum?.loading ? "Triggering…" : "Trigger + Update Weight"}
            </button>
            <TxFeedback k="momentum" />
          </form>
        </div>

        {/* Premium pool gating */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Verified Fan Access Control</h2>
          <form onSubmit={handleSetPremium} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Pool ID</label>
              <input className={inputCls} placeholder="0" type="number" value={premiumForm.poolId}
                onChange={e => setPremiumForm(f => ({ ...f, poolId: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Mode</label>
              <select className={inputCls} value={premiumForm.premiumOnly ? "true" : "false"}
                onChange={e => setPremiumForm(f => ({ ...f, premiumOnly: e.target.value === "true" }))}>
                <option value="true">Verified ticket required</option>
                <option value="false">Open to all fans</option>
              </select>
            </div>
            <button type="submit" disabled={status.premium?.loading} className="btn-primary">
              {status.premium?.loading ? "Saving…" : "Save Pool Access"}
            </button>
            <TxFeedback k="premium" />
          </form>
        </div>

        {/* Ticket utility config */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Ticket Utility & Vote Weight Config</h2>
          <form onSubmit={handleTicketConfig} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Ticket Contract Address (optional update)</label>
              <input className={inputCls} placeholder="0x…" value={ticketConfig.ticketAddress}
                onChange={e => setTicketConfig(f => ({ ...f, ticketAddress: e.target.value }))} />
            </div>
            <div>
              <label className={labelCls}>Ticket Point Boost (BPS)</label>
              <input className={inputCls} placeholder="12000" type="number" value={ticketConfig.boostBps}
                onChange={e => setTicketConfig(f => ({ ...f, boostBps: e.target.value }))} required />
            </div>
            <button type="submit" disabled={status.ticketcfg?.loading} className="btn-primary">
              {status.ticketcfg?.loading ? "Saving…" : "Save Ticket Utility"}
            </button>
            <TxFeedback k="ticketcfg" />
          </form>
        </div>

        {/* Create Ticket Category */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Create Ticket Category</h2>
          <form onSubmit={handleCreateCategory} className="flex flex-col gap-3">
            <div>
              <label className={labelCls}>Match ID</label>
              <input className={inputCls} placeholder="0" type="number" value={ticketForm.matchId}
                onChange={e => setTicketForm(f => ({ ...f, matchId: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Category Name</label>
              <select className={inputCls} value={ticketForm.name}
                onChange={e => setTicketForm(f => ({ ...f, name: e.target.value }))}>
                {["Gold Stand", "Silver Stand", "General", "VIP Box", "Media Box"].map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Price (ETH)</label>
              <input className={inputCls} placeholder="0.05" type="number" step="0.001" value={ticketForm.price}
                onChange={e => setTicketForm(f => ({ ...f, price: e.target.value }))} required />
            </div>
            <div>
              <label className={labelCls}>Max Supply</label>
              <input className={inputCls} placeholder="500" type="number" value={ticketForm.maxSupply}
                onChange={e => setTicketForm(f => ({ ...f, maxSupply: e.target.value }))} required />
            </div>
            <button type="submit" disabled={status.ticket?.loading} className="btn-primary">
              {status.ticket?.loading ? "Creating…" : "Create Category"}
            </button>
            <TxFeedback k="ticket" />
          </form>
        </div>

        {/* Activate Match (quick shortcut) */}
        <div className="card">
          <h2 className="font-display font-semibold text-white mb-4">Activate Match</h2>
          <p className="text-sm text-mauve-400 mb-3">Set a match from Pending → Active (oracle only).</p>
          <div className="flex gap-2">
            <input
              id="activateMatchId"
              className={inputCls}
              placeholder="Match ID"
              type="number"
            />
            <button
              className="btn-primary px-4 text-sm whitespace-nowrap"
              onClick={() => {
                const v = document.getElementById("activateMatchId").value;
                if (v !== "") handleActivateMatch(Number(v));
              }}
            >
              Activate
            </button>
          </div>
          {Object.entries(status)
            .filter(([k]) => k.startsWith("activate_"))
            .map(([k]) => <TxFeedback key={k} k={k} />)
          }
        </div>
      </div>
    </Layout>
  );
}
