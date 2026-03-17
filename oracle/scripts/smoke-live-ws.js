const WebSocket = require("ws");

const url = process.env.LIVE_WS_URL || "ws://localhost:4000/live/ws";
const matchId = Number(process.env.LIVE_MATCH_ID || 0);
const timeoutMs = Number(process.env.LIVE_SMOKE_TIMEOUT_MS || 15000);

const ws = new WebSocket(url);
let updates = 0;

function printMatchUpdate(payload) {
  const match = payload?.match || {};
  const state = payload?.state || {};
  const recent = Array.isArray(state.commentary) ? state.commentary.slice(-3) : [];

  console.log("--- live update ---");
  console.log(`match: ${match.teamA || "?"} vs ${match.teamB || "?"} (#${match.matchId ?? "?"})`);
  console.log(`phase: ${state.phase || "?"} | source: ${state.source || "?"}`);
  console.log(`score: ${state.scoreLine || `${state.runs || 0}/${state.wickets || 0} (${state.overs || "0.0"})`}`);
  if (recent.length === 0) {
    console.log("recent balls: none");
  } else {
    console.log("recent balls:");
    for (const b of recent) {
      console.log(`  ${b.over || "?"} · ${b.result || "BALL"} (${b.runs ?? 0})`);
    }
  }
}

ws.on("open", () => {
  console.log(`[smoke] connected to ${url}`);
  ws.send(JSON.stringify({ type: "subscribe_match", matchId }));
});

ws.on("message", (buffer) => {
  try {
    const msg = JSON.parse(String(buffer));
    if (msg?.type === "schedule_snapshot") {
      console.log(`[smoke] schedule snapshot received (${(msg?.data?.matches || []).length} matches)`);
      return;
    }

    if (msg?.type === "match_update" && Number(msg?.data?.match?.matchId) === matchId) {
      updates += 1;
      printMatchUpdate(msg.data);
      if (updates >= 4) {
        console.log("[smoke] received enough updates, closing.");
        ws.close();
      }
    }
  } catch (err) {
    console.error("[smoke] parse error:", err.message);
  }
});

ws.on("error", (err) => {
  console.error("[smoke] websocket error:", err.message);
  process.exit(1);
});

ws.on("close", () => {
  console.log("[smoke] websocket closed");
  process.exit(0);
});

setTimeout(() => {
  console.error(`[smoke] timeout after ${timeoutMs}ms`);
  try { ws.close(); } catch {}
  process.exit(1);
}, timeoutMs);
