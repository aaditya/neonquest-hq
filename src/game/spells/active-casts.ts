// In-memory store of casts currently in their cast window.
//
// The cast/counter pipeline (CP3) is two-phase: `cast()` validates and
// registers an ActiveCast, then a setTimeout fires the resolve step. While
// a cast sits between the two phases, it lives here — counter spells query
// this store to find what they can intercept.
//
// All durations are wall-clock ms. State is memory-only and cleared on
// player disconnect / death / round boundary by the session lifecycle.

import type { ResolvedTarget, SpellDef } from "./types.js";

export type ActiveCastStatus =
  | "pending"            // in cast window, no counter yet
  | "countered-negate"   // intercepted; resolve will skip effects
  | "countered-reflect"  // intercepted; resolve will redirect to caster
  | "countered-absorb"   // intercepted; counter's caster benefits
  | "countered-weaken"   // intercepted; resolve runs (currently no-op)
  | "countered-echo"     // intercepted; resolve runs (echo is TODO)
  | "resolved"
  | "rejected";

export interface ActiveCast {
  id: string;
  caster: string;
  casterLevel: number;
  spell: SpellDef;
  target: ResolvedTarget;
  startedAtMs: number;
  resolveAtMs: number;
  /** End of the interruptible window. Counters past this point miss. */
  interruptUntilMs: number;
  /** ms cast time (already factored in scaling). 0 = instant. */
  castTimeMs: number;
  status: ActiveCastStatus;
  /** Set when a counter intercepts this cast. */
  counteredBy?: string;
}

const byId = new Map<string, ActiveCast>();
const byCaster = new Map<string, string>();
let counter = 0;

export function nextCastId(caster: string): string {
  counter += 1;
  return `${caster}#${counter}`;
}

export function register(cast: ActiveCast): void {
  byId.set(cast.id, cast);
  byCaster.set(cast.caster, cast.id);
}

export function get(id: string): ActiveCast | undefined {
  return byId.get(id);
}

export function getActiveForCaster(caster: string): ActiveCast | undefined {
  const id = byCaster.get(caster);
  if (!id) return undefined;
  const c = byId.get(id);
  if (!c || c.status === "resolved" || c.status === "rejected") return undefined;
  return c;
}

/**
 * Find a cast eligible for interception: still in the interrupt window, not
 * already countered, of one of the target categories, not cast by the
 * counter-caster themselves.
 *
 * Returns the most recently started match — newer casts are more likely to
 * still be in their interruptible window.
 */
export function findInterruptable(args: {
  categories: ReadonlySet<string>;
  nowMs: number;
  excludeCaster: string;
}): ActiveCast | undefined {
  const { categories, nowMs, excludeCaster } = args;
  let best: ActiveCast | undefined;
  for (const c of byId.values()) {
    if (c.status !== "pending") continue;
    if (c.caster === excludeCaster) continue;
    if (c.interruptUntilMs <= nowMs) continue;
    if (!categories.has(c.spell.category)) continue;
    if (!best || c.startedAtMs > best.startedAtMs) best = c;
  }
  return best;
}

export function markCountered(
  id: string,
  status: Extract<ActiveCastStatus,
    | "countered-negate"
    | "countered-reflect"
    | "countered-absorb"
    | "countered-weaken"
    | "countered-echo"
  >,
  by: string,
): void {
  const c = byId.get(id);
  if (!c) return;
  c.status = status;
  c.counteredBy = by;
}

export function markResolved(id: string): void {
  const c = byId.get(id);
  if (!c) return;
  c.status = "resolved";
  // Don't delete immediately — tests and the resolve callback may still
  // need to read the row. The clear-on-disconnect path sweeps stale rows.
}

export function remove(id: string): void {
  const c = byId.get(id);
  if (!c) return;
  byId.delete(id);
  if (byCaster.get(c.caster) === id) byCaster.delete(c.caster);
}

export function removeForCaster(caster: string): void {
  const id = byCaster.get(caster);
  if (id) {
    byId.delete(id);
    byCaster.delete(caster);
  }
}

/** Test-only: clear all state. */
export function reset(): void {
  byId.clear();
  byCaster.clear();
  counter = 0;
}
