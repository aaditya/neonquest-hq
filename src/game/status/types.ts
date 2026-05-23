// Status effect types — v2 (CP4).
//
// A StatusDef is declarative: callbacks for lifecycle events, the cadence
// at which it ticks (in milliseconds), plus the v2 metadata that drives
// counter targeting and the gate system:
//
//   * `category` — one of 5 (dot/cc/debuff/buff/hex). Counters target by
//     category; balance review groups by category.
//   * `dispellable` — true if `cleanse()` / `dispel()` can remove it.
//     Hexes (doom, marked) intentionally false: must be hard-countered.
//   * `stacking` — what `apply()` does when this status is already active.
//     `stack` keeps both and lets durations sum (default), `refresh` resets
//     duration to the new value, `ignore` discards the new application.
//   * `gates` — the validation hooks cast.ts reads at the start of every
//     cast. Multiple statuses with the same gate compose (e.g. two
//     manaCostMult statuses multiply together).
//
// Active state lives in src/game/status/state.ts (memory-only).

import type { StatusCategory } from "./categories.js";

export type StatusId =
  // dot
  | "poison"
  | "mana-burn"
  | "bleed"
  // cc
  | "silenced"
  | "rooted"
  // debuff
  | "slowed"
  | "confused"
  // buff
  | "overclock"
  | "warded"
  | "phased"
  // hex
  | "doom"
  | "marked";

export interface ActiveStatus {
  id: StatusId;
  appliedAtMs: number;
  expiresAtMs: number;
  /** Counter for cadence-aware effects (e.g. poison tick every 1s). */
  tickCount: number;
}

export interface StatusGates {
  /** If true, blocks every cast attempt. */
  cantCast?: boolean;
  /** If true, items can't be drunk / used. */
  cantUseItems?: boolean;
  /** If true, single-target spells re-roll random-other at resolve. */
  randomTargeting?: boolean;
  /** Multiplier on castTime. Composes (multiplies) across statuses. */
  castTimeMult?: number;
  /** Multiplier on manaCost. Composes (multiplies) across statuses. */
  manaCostMult?: number;
}

export interface StatusDef {
  id: StatusId;
  category: StatusCategory;
  /** Human-readable for chat / UI. */
  name: string;
  /** Default duration if `apply()` doesn't override. */
  defaultDurationMs: number;
  /** Counter primitives that target dispellable statuses ignore this id
   *  when false. Hexes typically false. Default true (set explicitly). */
  dispellable: boolean;
  /** How `apply()` behaves on an already-active status. Default `stack`. */
  stacking: "stack" | "refresh" | "ignore";
  /** Gate hooks consulted at cast validation time. Optional. */
  gates?: StatusGates;
  /** Run on first apply for this status on this player. */
  onApply?: (player: string) => void;
  /** Run per matching tick (gated by tickEveryMs). */
  onTick?: (player: string, status: ActiveStatus) => void;
  /** Run when removed or expired. */
  onExpire?: (player: string) => void;
  /** Tick cadence in milliseconds. Framework converts to tick count. */
  tickEveryMs?: number;
}
