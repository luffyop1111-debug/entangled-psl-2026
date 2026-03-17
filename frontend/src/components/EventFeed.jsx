import { useEffect, useRef, useState } from "react";
import InteractiveCard from "./InteractiveCard";

// EventFeed polls the oracle /events endpoint and shows a live feed
export default function EventFeed({ matchId }) {
  const [events, setEvents] = useState([]);
  const listRef = useRef(null);

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_ORACLE_URL || "http://localhost:4000"}/events/${matchId}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setEvents(data.events || []);
      } catch {
        // oracle might not be running locally, just stay empty
      }
    }

    poll();
    const interval = setInterval(poll, 8000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [matchId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [events]);

  const EVENT_ICONS = {
    SIX:     "💥",
    WICKET:  "🎯",
    FIFTY:   "🌟",
    HUNDRED: "⭐",
    WIN:     "🏆",
    PAYOUT:  "💸",
    MOMENTUM: "📈",
    TIP: "💸",
    TICKET: "🎟️",
  };

  const EVENT_LABELS = {
    SIX: "Boundary Six",
    WICKET: "Wicket",
    FIFTY: "Half Century",
    HUNDRED: "Century",
    WIN: "Match Outcome Verified",
    PAYOUT: "Program Disbursement Settled",
    MOMENTUM: "Allocation Weight Updated",
    TIP: "Player Donation Settled",
    "TIP+IMPACT": "Donation Routed to Program Pool",
    TICKET: "Verified Ticket Minted",
  };

  const explorerUrl = process.env.NEXT_PUBLIC_EXPLORER_URL;

  return (
    <div className="card reveal">
      <h3 className="font-display font-semibold text-white mb-1 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse-slow" />
        Proof Wall
      </h3>
      <p className="text-xs text-mauve-500 mb-3">
        Public evidence trail of oracle events, fan actions, and disbursements with WireScan tx proofs.
      </p>

      <div
        ref={listRef}
        className="h-48 overflow-y-auto flex flex-col gap-2 text-sm pr-1"
      >
        {events.length === 0 ? (
          <p className="text-mauve-600 text-center mt-16">No events yet — match may not have started</p>
        ) : (
          events.map((ev, i) => (
            <InteractiveCard
              key={i}
              className="flex items-center gap-2.5 animate-fade-in bg-mauve-900/35 border border-mauve-800/40 rounded-xl px-3 py-2"
            >
              <span className="text-lg">{EVENT_ICONS[ev.type] || "📡"}</span>
              <div className="flex-1">
                <span className="font-semibold text-white">{EVENT_LABELS[ev.type] || ev.type}</span>
                {ev.poolId !== undefined && (
                  <span className="text-mauve-400"> · Pool #{ev.poolId}</span>
                )}
                {ev.multiplierBps !== undefined && (
                  <span className="text-amber-300"> · {(Number(ev.multiplierBps) / 10000).toFixed(2)}x</span>
                )}
              </div>
              <div className="text-right">
                <span className="text-mauve-600 text-xs block">
                  {new Date(ev.timestamp * 1000).toLocaleTimeString("en-PK", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
                {ev.txHash && explorerUrl && (
                  <a
                    href={`${explorerUrl}/tx/${ev.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-mauve-400 hover:text-mauve-200 underline"
                  >
                    tx ↗
                  </a>
                )}
              </div>
            </InteractiveCard>
          ))
        )}
      </div>
    </div>
  );
}
