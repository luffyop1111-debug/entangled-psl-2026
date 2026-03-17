require("dotenv").config();
const express = require("express");
const cors    = require("cors");
const http    = require("http");
const { WebSocketServer } = require("ws");
const { router: eventsRouter, replayOnChainEvents } = require("./routes/events");
const { router: liveRouter, startLiveMatchEngine } = require("./routes/live");
const { getScheduleSnapshot, getMatchSnapshot, getStreamStatus } = require("./lib/liveEngine");

const app  = express();
const PORT = process.env.PORT || 4000;
const DEBUG = process.env.DEBUG === "true";
const server = http.createServer(app);
let broadcastSequence = 0;

// ── Middleware ────────────────────────────────────────────────────────────
const allowedOrigins = Array.from(new Set([
  ...String(process.env.ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
  "http://localhost:3000",
  "http://localhost:3002",
]));

app.use(cors({
  origin(origin, cb) {
    // allow same-origin requests (no origin header) and whitelisted origins
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error("Not allowed by CORS"));
  },
  methods: ["GET", "POST"],
}));

app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", service: "PSL Impact Oracle" }));
app.use("/events", eventsRouter);
app.use("/live", liveRouter);

// ── 404 handler ───────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: "Not found" }));

const wss = new WebSocketServer({
  server,
  path: "/live/ws",
  // Cap incoming message size to 64 KB — protects against oversized payloads.
  maxPayload: 64 * 1024,
});

function sendToClient(client, message) {
  if (client.readyState !== client.OPEN) return;
  client.send(JSON.stringify(attachSequence(message)));
}

function attachSequence(message) {
  const sequence = broadcastSequence++;
  if (!message || typeof message !== "object") return message;
  if (!message.data || typeof message.data !== "object") {
    return { ...message, sequence };
  }

  return {
    ...message,
    data: {
      ...message.data,
      sequence,
    },
  };
}

function broadcastLive(message) {
  const sequenced = attachSequence(message);
  for (const client of wss.clients) {
    if (client.readyState !== client.OPEN) continue;

    if (sequenced?.type === "match_update" && client.subscribedMatchIds?.size > 0) {
      const mid = Number(sequenced?.data?.match?.matchId);
      if (!client.subscribedMatchIds.has(mid)) continue;
    }

    client.send(JSON.stringify(sequenced));
  }
}

wss.on("connection", (socket) => {
  socket.subscribedMatchIds = new Set();

  sendToClient(socket, {
    type: "schedule_snapshot",
    data: {
      now: Math.floor(Date.now() / 1000),
      matches: getScheduleSnapshot(),
    },
  });

  sendToClient(socket, {
    type: "stream_status",
    data: getStreamStatus(),
  });

  socket.on("message", (buffer) => {
    try {
      const payload = JSON.parse(String(buffer || "{}"));
      if (payload?.type === "subscribe_match" && payload.matchId !== undefined) {
        const mid = Number(payload.matchId);
        socket.subscribedMatchIds.add(mid);
        const snapshot = getMatchSnapshot(mid);
        if (snapshot) {
          sendToClient(socket, { type: "match_update", data: snapshot });
        }
      }

      if (payload?.type === "unsubscribe_match" && payload.matchId !== undefined) {
        socket.subscribedMatchIds.delete(Number(payload.matchId));
      }
    } catch {
      // Ignore malformed websocket payloads.
    }
  });
});

// ── Start ─────────────────────────────────────────────────────────────────
server.listen(PORT, async () => {
  if (DEBUG) {
    console.log(`[oracle] PSL Impact Oracle running on port ${PORT}`);
  }
  await replayOnChainEvents();
  startLiveMatchEngine({ onBroadcast: broadcastLive });
});
