// Unified tick loop.
//
// One setInterval that fires at TICK_MS, walks each registered Ticker in
// registration order, and catches errors so a single broken subsystem can't
// stop the loop. Subsystems opt into a slower cadence via `everyN` (e.g. mana
// regen runs every 50 ticks = 5s at 100ms tick rate).
//
// This is the foundation Phase 1 builds on. The command queue, cooldown
// expiry sweeps, status ticks, and projectile updates all become Tickers.

import { log } from "../log.js";

// 33ms ≈ 30 TPS. Bumped from 100ms (10 TPS) once we accepted the design
// constraint of richer per-tick combat (cast windows, position-based loot,
// status onTick granularity). The unified loop still serializes work so the
// effective CPU cost is ~3× more wake-ups doing small bookkeeping — trivial
// at our 16-20 player cap.
const TICK_MS = 33;

export interface Ticker {
  /** Stable name for diagnostics + error messages. */
  name: string;
  /** Invoked once per matching tick. `nowSec` is monotonic-ish wall clock. */
  tick: (nowSec: number) => void | Promise<void>;
  /** Run only every N ticks. Default 1 = every tick. Use everyMs if you'd
   *  rather think in milliseconds (recommended for new code). */
  everyN?: number;
  /** Cadence in milliseconds. Converted to ticks internally so callers don't
   *  need to know TICK_MS. Takes precedence over everyN if both are set. */
  everyMs?: number;
}

const tickers: Ticker[] = [];
let tickCount = 0;
let timer: NodeJS.Timeout | null = null;

function effectiveEveryN(t: Ticker): number {
  if (t.everyMs !== undefined) {
    return Math.max(1, Math.round(t.everyMs / TICK_MS));
  }
  return t.everyN ?? 1;
}

export function register(ticker: Ticker): void {
  tickers.push(ticker);
}

/** Test-only: drop all registrations. */
export function reset(): void {
  tickers.length = 0;
  tickCount = 0;
}

/** Test-only: invoke one tick synchronously. */
export function tickOnce(nowSec = Date.now() / 1000): void {
  tickCount++;
  for (const t of tickers) {
    const everyN = effectiveEveryN(t);
    if (tickCount % everyN !== 0) continue;
    try {
      const r = t.tick(nowSec);
      if (r instanceof Promise) {
        r.catch((err: unknown) => {
          log.error("ticker error", { name: t.name, err: String(err) });
        });
      }
    } catch (err) {
      log.error("ticker error", { name: t.name, err: String(err) });
    }
  }
}

export function start(): void {
  if (timer) return;
  timer = setInterval(() => tickOnce(), TICK_MS);
  // Don't keep the event loop alive solely on the tick timer.
  timer.unref();
  log.info("tick loop started", { tickMs: TICK_MS });
}

export function stop(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export { TICK_MS };
