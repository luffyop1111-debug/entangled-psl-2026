const express = require("express");
const {
  OFFICIAL_2026_TEAMS,
  startLiveEngine,
  getScheduleSnapshot,
  getMatchSnapshot,
  getStreamStatus,
  getNextUpcomingMatch,
} = require("../lib/liveEngine");
const { pushProofEvent } = require("./events");

const router = express.Router();

router.get("/schedule", (_req, res) => {
  const matches = getScheduleSnapshot();
  res.json({ now: Math.floor(Date.now() / 1000), matches });
});

router.get("/state/:matchId", (req, res) => {
  const snapshot = getMatchSnapshot(req.params.matchId);
  if (!snapshot) return res.status(404).json({ error: "match not found in 2026 schedule" });
  return res.json({ now: Math.floor(Date.now() / 1000), ...snapshot });
});

router.get("/active", (_req, res) => {
  const matches = getScheduleSnapshot().filter((m) => m.phase === "live");
  res.json({ now: Math.floor(Date.now() / 1000), matches });
});

router.get("/teams", (_req, res) => {
  res.json({ teams: OFFICIAL_2026_TEAMS });
});

router.get("/source", (_req, res) => {
  res.json(getStreamStatus());
});

router.get("/next", (_req, res) => {
  const next = getNextUpcomingMatch();
  if (!next) return res.json({ message: "Season not yet scheduled" });
  return res.json({ now: Math.floor(Date.now() / 1000), nextMatch: next });
});

function startLiveMatchEngine({ onBroadcast } = {}) {
  startLiveEngine({
    onProofEvent(matchId, event) {
      pushProofEvent(matchId, event);
    },
    onBroadcast,
  });
}

module.exports = { router, startLiveMatchEngine };
