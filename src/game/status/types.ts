// Status effect types.
//
// A StatusDef is declarative: callbacks for lifecycle events plus the
// cadence at which it ticks (in unified-tick-loop ticks). Active status
// state is kept in src/game/status/state.ts (memory-only).
//
// Movement-first philosophy reminder: every status here should ultimately
// affect Tron physics (rubber, speed, walls) rather than abstract HP. The
// engine integration for per-player physics commands is *speculative* —
// once we observe whether `CYCLE_SPEED <name> <value>` works, we either
// keep the direct path or pivot to zone-mediated application.

export type StatusId =
  | "poison"
  | "frost"
  | "overclock"
  | "entropy"
  | "slipstream"
  | "fracture"
  // CP3 added gate-only statuses for the cast/counter pipeline. Defs land
  // in CP4 (Status engine v2); validation already consults `state.get` so
  // the gate hooks are useful as soon as anything seeds these via apply().
  | "silenced"
  | "confused"
  | "weakened";

export interface ActiveStatus {
  id: StatusId;
  appliedAtMs: number;
  expiresAtMs: number;
  /** Counter for cadence-aware effects (e.g. poison tick every 1s). */
  tickCount: number;
}

export interface StatusDef {
  id: StatusId;
  /** Human-readable for chat / UI. */
  name: string;
  /** Default duration if `apply()` doesn't override. */
  defaultDurationMs: number;
  /** Run on first apply for this status on this player. */
  onApply?: (player: string) => void;
  /** Run per matching tick (gated by tickEveryMs). */
  onTick?: (player: string, status: ActiveStatus) => void;
  /** Run when removed or expired. */
  onExpire?: (player: string) => void;
  /** Tick cadence in milliseconds. Framework converts to tick count using
   *  the active TICK_MS — status authors don't need to know it. */
  tickEveryMs?: number;
}
