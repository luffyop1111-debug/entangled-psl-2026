const express = require("express");
const { ethers } = require("ethers");
const { getContract, getProvider } = require("../lib/contract");

const router = express.Router();

// In-memory event log per match (resets on server restart)
// In production this would be a database
const eventLog = {}; // matchId => [{ type, poolId, timestamp, txHash }]

function pushEvent(matchId, event) {
  if (!eventLog[matchId]) eventLog[matchId] = [];
  eventLog[matchId].push(event);
}

function pushProofEvent(matchId, event) {
  pushEvent(Number(matchId), {
    ...event,
    matchId: Number(matchId),
    timestamp: event.timestamp || Math.floor(Date.now() / 1000),
  });
}

function encodeId(value) {
  return ethers.encodeBytes32String(value);
}

function decodeId(value) {
  try {
    return ethers.decodeBytes32String(value);
  } catch {
    return value;
  }
}

// ── GET /events/:matchId ──────────────────────────────────────────────────
router.get("/:matchId", (req, res) => {
  const { matchId } = req.params;
  res.json({ events: eventLog[matchId] || [] });
});

// ── POST /events/proof ────────────────────────────────────────────────────
// Body: { matchId, type, txHash, poolId?, multiplierBps? }
router.post("/proof", (req, res) => {
  const { matchId, type, txHash, poolId, multiplierBps, fan, impactWei } = req.body;
  if (matchId === undefined || !type || !txHash) {
    return res.status(400).json({ error: "matchId, type, txHash are required" });
  }

  const event = {
    type,
    matchId: Number(matchId),
    poolId: poolId !== undefined ? Number(poolId) : undefined,
    multiplierBps: multiplierBps !== undefined ? Number(multiplierBps) : undefined,
    fan: fan || undefined,
    impactWei: impactWei || undefined,
    timestamp: Math.floor(Date.now() / 1000),
    txHash,
  };

  pushEvent(Number(matchId), event);
  return res.json({ success: true, event });
});

// ── POST /events/trigger ──────────────────────────────────────────────────
// Body: { poolId, eventType, matchId, multiplierBps? }
// Requires oracle wallet to be configured
router.post("/trigger", async (req, res) => {
  const { poolId, eventType, matchId, multiplierBps } = req.body;

  if (poolId === undefined || !eventType || matchId === undefined) {
    return res.status(400).json({ error: "poolId, eventType, and matchId are required" });
  }

  try {
    const contract = getContract(true); // with signer
    const eventTypeId = encodeId(eventType);
    const tx = (multiplierBps !== undefined && multiplierBps !== null)
      ? await contract.triggerEventWithMomentum(poolId, eventTypeId, multiplierBps)
      : await contract.triggerEvent(poolId, eventTypeId);
    const receipt  = await tx.wait();

    const event = {
      type:      eventType,
      poolId:    Number(poolId),
      matchId:   Number(matchId),
      multiplierBps: multiplierBps !== undefined && multiplierBps !== null
        ? Number(multiplierBps)
        : undefined,
      timestamp: Math.floor(Date.now() / 1000),
      txHash:    receipt.hash,
    };

    pushEvent(Number(matchId), event);

    // Also capture payout/momentum proof records from the same tx logs.
    for (const log of receipt.logs || []) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (!parsed) continue;

        if (parsed.name === "PayoutDistributed") {
          pushEvent(Number(matchId), {
            type: "PAYOUT",
            poolId: Number(parsed.args.poolId),
            matchId: Number(matchId),
            timestamp: Math.floor(Date.now() / 1000),
            txHash: receipt.hash,
          });
        }

        if (parsed.name === "MomentumUpdated") {
          pushEvent(Number(matchId), {
            type: "MOMENTUM",
            poolId: Number(poolId),
            matchId: Number(matchId),
            multiplierBps: Number(parsed.args.multiplierBps),
            timestamp: Math.floor(Date.now() / 1000),
            txHash: receipt.hash,
          });
        }
      } catch {
        // Ignore unknown logs from other contracts.
      }
    }

    res.json({ success: true, txHash: receipt.hash, event });
  } catch (e) {
    res.status(500).json({ error: e.reason || e.message });
  }
});

// ── POST /events/award-points ─────────────────────────────────────────────
// Body: { poolId, stakers: ["0x..."] }
router.post("/award-points", async (req, res) => {
  const { poolId, stakers } = req.body;
  if (poolId === undefined || !Array.isArray(stakers)) {
    return res.status(400).json({ error: "poolId and stakers[] required" });
  }

  try {
    const contract = getContract(true);
    const tx       = await contract.awardPoints(poolId, stakers);
    const receipt  = await tx.wait();
    res.json({ success: true, txHash: receipt.hash });
  } catch (e) {
    res.status(500).json({ error: e.reason || e.message });
  }
});

// ── POST /events/activate-match ───────────────────────────────────────────
router.post("/activate-match", async (req, res) => {
  const { matchId } = req.body;
  if (matchId === undefined) return res.status(400).json({ error: "matchId required" });
  try {
    const contract = getContract(true);
    const tx       = await contract.activateMatch(matchId);
    const receipt  = await tx.wait();
    res.json({ success: true, txHash: receipt.hash });
  } catch (e) {
    res.status(500).json({ error: e.reason || e.message });
  }
});

// ── Replay on-chain PoolTriggered events into in-memory log on startup ────
async function replayOnChainEvents() {
  try {
    const contract = getContract(false);
    const [triggerLogs, payoutLogs, momentumLogs] = await Promise.all([
      contract.queryFilter(contract.filters.PoolTriggered(), 0, "latest"),
      contract.queryFilter(contract.filters.PayoutDistributed(), 0, "latest"),
      contract.queryFilter(contract.filters.MomentumUpdated(), 0, "latest"),
    ]);

    for (const log of triggerLogs) {
      const { poolId, eventType, timestamp } = log.args;
      const pool = await contract.getPool(Number(poolId));
      pushEvent(Number(pool.matchId), {
        type:      decodeId(eventType),
        poolId:    Number(poolId),
        matchId:   Number(pool.matchId),
        timestamp: Number(timestamp),
        txHash:    log.transactionHash,
      });
    }

    for (const log of payoutLogs) {
      const { poolId } = log.args;
      const pool = await contract.getPool(Number(poolId));
      pushEvent(Number(pool.matchId), {
        type: "PAYOUT",
        poolId: Number(poolId),
        matchId: Number(pool.matchId),
        timestamp: Math.floor(Date.now() / 1000),
        txHash: log.transactionHash,
      });
    }

    for (const log of momentumLogs) {
      const { matchId, multiplierBps } = log.args;
      pushEvent(Number(matchId), {
        type: "MOMENTUM",
        matchId: Number(matchId),
        multiplierBps: Number(multiplierBps),
        timestamp: Math.floor(Date.now() / 1000),
        txHash: log.transactionHash,
      });
    }

    console.log(`[oracle] Replayed ${triggerLogs.length + payoutLogs.length + momentumLogs.length} on-chain events into in-memory log`);
  } catch (e) {
    console.warn("[oracle] Could not replay events:", e.message);
  }
}

module.exports = { router, replayOnChainEvents, pushProofEvent };
