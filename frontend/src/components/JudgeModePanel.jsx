import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { useAccount, useWalletClient } from "wagmi";
import { getMarketContract, getTicketContract, getWalletSigner, TICKET_ADDRESS } from "../lib/contract";

function formatGas(v) {
  if (!v && v !== 0n) return "—";
  try {
    return Number(v).toLocaleString("en-US");
  } catch {
    return String(v);
  }
}

export default function JudgeModePanel({ matchId, momentumBps = 10000, pools = [] }) {
  const [events, setEvents] = useState([]);
  const [gas, setGas] = useState({
    stake: null,
    routedTip: null,
    ticketBuy: null,
  });
  const [gasLoading, setGasLoading] = useState(false);

  const { address, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();

  useEffect(() => {
    if (matchId === undefined) return;
    let cancelled = false;

    async function pollProof() {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/events/${matchId}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          const list = Array.isArray(data.events) ? data.events : [];
          setEvents(list.slice(-5).reverse());
        }
      } catch {
        // Best-effort in demo mode.
      }
    }

    pollProof();
    const interval = setInterval(pollProof, 6000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [matchId]);

  useEffect(() => {
    if (!walletClient || matchId === undefined) {
      setGas({ stake: null, routedTip: null, ticketBuy: null });
      return;
    }

    async function loadGas() {
      setGasLoading(true);
      try {
        const signer = await getWalletSigner(walletClient);
        const market = getMarketContract(signer);

        const firstPoolId = pools[0]?.id;
        const estimateStake = firstPoolId !== undefined
          ? await market.stake.estimateGas(firstPoolId, { value: ethers.parseEther("0.01") })
          : null;

        const estimateRoutedTip = firstPoolId !== undefined
          ? await market.tipPlayerWithImpact.estimateGas(
              address || ethers.ZeroAddress,
              matchId,
              firstPoolId,
              2000,
              { value: ethers.parseEther("0.01") }
            )
          : null;

        let estimateTicket = null;
        if (TICKET_ADDRESS) {
          try {
            const ticket = getTicketContract(signer);
            estimateTicket = await ticket.buyTicket.estimateGas(0, { value: ethers.parseEther("0.05") });
          } catch {
            estimateTicket = null;
          }
        }

        setGas({
          stake: estimateStake,
          routedTip: estimateRoutedTip,
          ticketBuy: estimateTicket,
        });
      } catch {
        setGas({ stake: null, routedTip: null, ticketBuy: null });
      } finally {
        setGasLoading(false);
      }
    }

    loadGas();
  }, [walletClient, address, matchId, pools]);

  const demoSteps = useMemo(() => {
    const byType = {};
    for (const ev of events) {
      if (!byType[ev.type]) byType[ev.type] = ev;
    }

    return [
      {
        t: "0:00 - 0:15",
        title: "Buy verified ticket",
        expected: "Wallet gets match ticket NFT, fan utility unlocked.",
        tx: byType.TICKET?.txHash || "Pending run",
      },
      {
        t: "0:15 - 0:35",
        title: "Support a player + route to program pool",
        expected: "Donation is sent to player and routed portion is pledged to the grassroots program pool.",
        tx: byType["TIP+IMPACT"]?.txHash || byType.TIP?.txHash || "Pending run",
      },
      {
        t: "0:35 - 0:55",
        title: "Trigger milestone event",
        expected: "Match milestone updates program allocation weight (e.g. 1.4x/1.8x/2.2x).",
        tx: byType.MOMENTUM?.txHash || byType.WICKET_POWERPLAY?.txHash || byType.SIX_DEATH?.txHash || "Pending run",
      },
      {
        t: "0:55 - 1:15",
        title: "Oracle settles disbursement",
        expected: "Beneficiary receives disbursement on-chain, proof wall appends tx.",
        tx: byType.PAYOUT?.txHash || "Pending run",
      },
      {
        t: "1:15 - 1:30",
        title: "Show proof wall receipts",
        expected: "Judge verifies all actions through WireScan links.",
        tx: events[0]?.txHash || "Pending run",
      },
    ];
  }, [events]);

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display font-semibold text-white text-sm">Judge Mode</h3>
        <span className="tag">Demo Ready</span>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
        <div className="rounded-xl border border-mauve-800/40 bg-mauve-900/20 px-3 py-2">
          <p className="text-mauve-500">MetaMask</p>
          <p className={`font-semibold ${isConnected ? "text-green-300" : "text-amber-300"}`}>
            {isConnected ? "Connected" : "Not connected"}
          </p>
        </div>
        <div className="rounded-xl border border-mauve-800/40 bg-mauve-900/20 px-3 py-2">
          <p className="text-mauve-500">Allocation Weight</p>
          <p className="text-white font-semibold">{(Number(momentumBps || 10000) / 10000).toFixed(2)}x</p>
        </div>
      </div>

      <div className="rounded-xl border border-mauve-800/40 bg-mauve-900/20 p-3 mb-4">
        <p className="text-xs text-mauve-400 mb-2">Gas Per Action (estimate)</p>
        <div className="space-y-1 text-xs">
          <p className="text-mauve-300">Pledge 0.01 ETH: <span className="text-white">{gasLoading ? "…" : formatGas(gas.stake)}</span></p>
          <p className="text-mauve-300">Donate+Route 0.01 ETH: <span className="text-white">{gasLoading ? "…" : formatGas(gas.routedTip)}</span></p>
          <p className="text-mauve-300">Buy Ticket: <span className="text-white">{gasLoading ? "…" : formatGas(gas.ticketBuy)}</span></p>
        </div>
      </div>

      <div className="rounded-xl border border-mauve-800/40 bg-mauve-900/20 p-3 mb-4">
        <p className="text-xs text-mauve-400 mb-2">Last 5 Proof TXs</p>
        <div className="space-y-1">
          {events.length === 0 ? (
            <p className="text-xs text-mauve-600">No proof txs captured yet.</p>
          ) : events.map((ev, i) => (
            <div key={`${ev.txHash}_${i}`} className="text-xs flex items-center justify-between gap-2">
              <span className="text-mauve-300 truncate">{ev.type}</span>
              {process.env.NEXT_PUBLIC_EXPLORER_URL ? (
                <a
                  href={`${process.env.NEXT_PUBLIC_EXPLORER_URL}/tx/${ev.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-mauve-200 underline truncate"
                >
                  {ev.txHash.slice(0, 10)}...{ev.txHash.slice(-6)}
                </a>
              ) : (
                <span className="text-mauve-200 truncate">{ev.txHash.slice(0, 10)}...{ev.txHash.slice(-6)}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-mauve-800/40 bg-mauve-900/20 p-3">
        <p className="text-xs text-mauve-400 mb-2">90-Second Demo Script (Auto-Filled TX Hashes)</p>
        <div className="space-y-2">
          {demoSteps.map((step) => (
            <div key={step.t} className="text-xs border border-mauve-800/40 rounded-lg px-2.5 py-2">
              <p className="text-mauve-400">{step.t}</p>
              <p className="text-white font-semibold">{step.title}</p>
              <p className="text-mauve-400">Expected: {step.expected}</p>
              <p className="text-mauve-300 break-all">Tx: {step.tx}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
