// Sampled position log (CP8). Three responsibilities:
//
//   1. Decide whether a given recordPosition() call samples — every Nth
//      PLAYER_GRIDPOS per player.
//   2. Buffer sampled rows in memory.
//   3. Flush the buffer to PositionLog via `createMany`, on a tick or when
//      the batch fills.
//
// Why downsample: PLAYER_GRIDPOS fires at ~3 Hz per player. At a 16-player
// cap that's ~170k rows/hr unfiltered. The replay viewer doesn't need
// that resolution, and per-row INSERTs would dominate combat latency.
// Default rate 5 → ~0.6 Hz/player → ~35k rows/hr, batched ~once/sec.
//
// Config via env (read once at module load; tests use `_setConfig`):
//
//   POSITION_LOG_ENABLED      "1" | "0"      default "1"
//   POSITION_LOG_SAMPLE_RATE  positive int   default 5
//   POSITION_LOG_FLUSH_MS     positive int   default 1000
//   POSITION_LOG_MAX_BATCH    positive int   default 200
//
// Why no FK to Player: matches CombatLog. Bot positions are valid for
// replay; FK validation would dominate write cost.

import { prisma } from "../../db/client.js";
import { register } from "../../runtime/tick.js";
import { log } from "../../log.js";

interface PositionRow {
  at: Date;
  playerAuth: string;
  x: number;
  y: number;
}

let enabled = true;
let sampleRate = 5;
let flushMs = 1000;
let maxBatch = 200;

function loadConfigFromEnv(): void {
  enabled = process.env["POSITION_LOG_ENABLED"] !== "0";
  const sr = Number(process.env["POSITION_LOG_SAMPLE_RATE"]);
  if (Number.isFinite(sr) && sr > 0) sampleRate = Math.floor(sr);
  const fms = Number(process.env["POSITION_LOG_FLUSH_MS"]);
  if (Number.isFinite(fms) && fms > 0) flushMs = Math.floor(fms);
  const mb = Number(process.env["POSITION_LOG_MAX_BATCH"]);
  if (Number.isFinite(mb) && mb > 0) maxBatch = Math.floor(mb);
}
loadConfigFromEnv();

const buffer: PositionRow[] = [];
const counter = new Map<string, number>();

/**
 * Called by session.setPosition on every PLAYER_GRIDPOS event. Cheap:
 * one Map lookup + one push (at most). Async work is deferred to flush().
 */
export function recordPosition(name: string, x: number, y: number): void {
  if (!enabled) return;
  const n = (counter.get(name) ?? 0) + 1;
  counter.set(name, n);
  if (n % sampleRate !== 0) return;
  buffer.push({ at: new Date(), playerAuth: name, x, y });
  if (buffer.length >= maxBatch) {
    // Overflow-driven flush. Fire-and-forget; the next tick flush is a
    // safety net if this one fails.
    void flush().catch((err: unknown) => {
      log.error("position-log overflow flush failed", { err: String(err) });
    });
  }
}

/**
 * Drop the per-player counter when a player leaves. Their next session
 * starts sampling from the first event instead of inheriting a stale
 * mid-cycle offset. Buffered rows already captured are left to flush
 * normally — they're valid history.
 */
export function clearForPlayer(name: string): void {
  counter.delete(name);
}

/**
 * Drain the buffer to PositionLog via a single createMany. Returns the
 * number of rows written. On error the rows are dropped (not retried) to
 * keep the buffer bounded; the next tick will collect fresh ones.
 */
export async function flush(): Promise<number> {
  if (buffer.length === 0) return 0;
  const rows = buffer.splice(0, buffer.length);
  try {
    await prisma.positionLog.createMany({ data: rows });
    return rows.length;
  } catch (e: unknown) {
    log.error("position-log flush failed", { rows: rows.length, err: String(e) });
    return 0;
  }
}

export function registerPositionLogFlusher(): void {
  if (!enabled) {
    log.info("position-log disabled — skipping flusher registration");
    return;
  }
  register({
    name: "position-log",
    everyMs: flushMs,
    tick: () => {
      void flush().catch((err: unknown) => {
        log.error("position-log flush failed", { err: String(err) });
      });
    },
  });
}

// --------------------------------------------------------------------------
// Test-only helpers. Prefixed with _ so they read as internal at call sites.
// --------------------------------------------------------------------------

export function _reset(): void {
  buffer.length = 0;
  counter.clear();
  loadConfigFromEnv();
}

export function _setConfig(opts: {
  enabled?: boolean;
  sampleRate?: number;
  flushMs?: number;
  maxBatch?: number;
}): void {
  if (opts.enabled !== undefined) enabled = opts.enabled;
  if (opts.sampleRate !== undefined && opts.sampleRate > 0) sampleRate = Math.floor(opts.sampleRate);
  if (opts.flushMs !== undefined && opts.flushMs > 0) flushMs = Math.floor(opts.flushMs);
  if (opts.maxBatch !== undefined && opts.maxBatch > 0) maxBatch = Math.floor(opts.maxBatch);
}

export function _bufferSize(): number {
  return buffer.length;
}
