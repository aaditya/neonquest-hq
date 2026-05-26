// Process-side zone registry (CP18a).
//
// The engine has zones (SPAWN_ZONE) but no per-zone callback we can subscribe
// to from our script. We bridge the gap by:
//
//   1. Keeping a registry of zone specs in this module.
//   2. Re-emitting SPAWN_ZONE for each registered zone on a periodic ticker
//      (same trick the loot anchors use to keep their visuals alive across
//      round boundaries and the freestyle.sty re-INCLUDE).
//   3. Testing every PLAYER_GRIDPOS event against each zone's circle, and
//      firing process-side onEnter / onTick / onExit callbacks.
//
// CP18b+ uses this to rewrite features that the CP17 probe revealed as
// broken on 0.2.9_alpha (per-player CYCLE_* commands). The plan is in
// PROGRESS.md → CP18.
//
// What this module deliberately does NOT do:
//   * Mutate zone positions. A "moving" zone is implemented as unregister
//     + re-register at the new coords. Keeps the state machine trivial.
//   * Talk to the DB. Zones are ephemeral combat state; persistence is
//     the caller's problem.

import { emit } from "../../armagetron/commands.js";
import { register } from "../../runtime/tick.js";
import { onGrid } from "../session.js";
import { log } from "../../log.js";
import type { ZoneKind } from "../../armagetron/types.js";

export interface ZoneVisual {
  /** Engine color components, 0-15. */
  r: number;
  g: number;
  b: number;
  /** Per-second radius change. Negative shrinks. Default derived from refreshMs
   *  so the zone pulses (shrinks to zero just as the next emission arrives). */
  growth?: number;
}

export interface ZoneSpec {
  /** Explicit id. Auto-generated as `zone-<n>` when omitted. */
  id?: string;
  kind: ZoneKind;
  x: number;
  y: number;
  radius: number;
  /** Caster / anchor / owning player. Metadata only — no behaviour attached. */
  owner?: string;
  /** Re-emit cadence. Default 1000. */
  refreshMs?: number;
  /** Auto-unregister after this many ms. Default infinite. */
  ttlMs?: number;
  /** Visual override. Pass "none" to suppress SPAWN_ZONE emission entirely
   *  (proximity-only zone — invisible to clients, callbacks still fire). */
  visual?: ZoneVisual | "none";
  onEnter?: (player: string) => void;
  onTick?: (player: string, nowSec: number) => void;
  onExit?: (player: string) => void;
}

type ResolvedSpec = ZoneSpec & { id: string; refreshMs: number };

interface ZoneState {
  spec: ResolvedSpec;
  registeredAt: number;  // wall-ms
  lastEmittedAt: number; // wall-ms, 0 = never
  inside: Set<string>;
}

const zones = new Map<string, ZoneState>();
let counter = 0;

function defaultVisual(kind: ZoneKind): ZoneVisual {
  switch (kind) {
    case "death":    return { r: 15, g: 5,  b: 0  };
    case "target":   return { r: 15, g: 15, b: 4  };
    case "teleport": return { r: 5,  g: 5,  b: 15 };
    case "fortress": return { r: 5,  g: 15, b: 5  };
    case "win":      return { r: 15, g: 15, b: 15 };
    case "ball":     return { r: 15, g: 10, b: 5  };
  }
}

export function registerZone(spec: ZoneSpec): string {
  const id = spec.id ?? `zone-${++counter}`;
  if (zones.has(id)) {
    throw new Error(`zone ${id} already registered`);
  }
  const resolved: ResolvedSpec = { ...spec, id, refreshMs: spec.refreshMs ?? 1000 };
  zones.set(id, {
    spec: resolved,
    registeredAt: Date.now(),
    lastEmittedAt: 0,
    inside: new Set(),
  });
  log.debug("zone registered", { id, kind: spec.kind, x: spec.x, y: spec.y, radius: spec.radius });
  return id;
}

export function unregisterZone(id: string): void {
  const state = zones.get(id);
  if (!state) return;
  for (const player of state.inside) fireExit(state, player);
  zones.delete(id);
}

export function listZones(): readonly Readonly<ResolvedSpec>[] {
  return [...zones.values()].map((s) => s.spec);
}

export function getZone(id: string): Readonly<ResolvedSpec> | undefined {
  return zones.get(id)?.spec;
}

export function isInside(id: string, player: string): boolean {
  return zones.get(id)?.inside.has(player) ?? false;
}

/**
 * Called from session.setPosition on every PLAYER_GRIDPOS. Walks all zones,
 * fires enter/tick/exit callbacks based on proximity. Gated on onGrid so
 * dead players (whose final GRIDPOS may still be in flight) don't trigger
 * zones from beyond the grave.
 */
export function onPosition(name: string, x: number, y: number): void {
  if (!onGrid.has(name)) return;
  const nowSec = Date.now() / 1000;
  for (const state of zones.values()) {
    const { spec, inside } = state;
    const dx = x - spec.x;
    const dy = y - spec.y;
    const within = dx * dx + dy * dy <= spec.radius * spec.radius;
    const was = inside.has(name);
    if (within) {
      if (!was) {
        inside.add(name);
        fireEnter(state, name);
      }
      fireTick(state, name, nowSec);
    } else if (was) {
      inside.delete(name);
      fireExit(state, name);
    }
  }
}

/**
 * Called from session.onPlayerLeft (or any code path removing a player) so
 * onExit fires and ghost membership doesn't accumulate.
 */
export function clearForPlayer(name: string): void {
  for (const state of zones.values()) {
    if (state.inside.delete(name)) fireExit(state, name);
  }
}

/**
 * Drop every zone, firing onExit for occupants first. Called from
 * session.onRoundStarted — the engine wipes its zone set at round boundary,
 * so our registry needs to match. (Loot anchors live in their own module
 * and re-emit themselves; they are not in this registry.)
 */
export function clearAll(): void {
  for (const state of zones.values()) {
    for (const player of state.inside) fireExit(state, player);
  }
  zones.clear();
}

function fireEnter(state: ZoneState, name: string): void {
  try { state.spec.onEnter?.(name); }
  catch (err) { log.error("zone onEnter", { id: state.spec.id, err: String(err) }); }
}

function fireTick(state: ZoneState, name: string, nowSec: number): void {
  try { state.spec.onTick?.(name, nowSec); }
  catch (err) { log.error("zone onTick", { id: state.spec.id, err: String(err) }); }
}

function fireExit(state: ZoneState, name: string): void {
  try { state.spec.onExit?.(name); }
  catch (err) { log.error("zone onExit", { id: state.spec.id, err: String(err) }); }
}

function emitVisual(state: ZoneState): void {
  const { spec } = state;
  if (spec.visual === "none") return;
  const v = spec.visual ?? defaultVisual(spec.kind);
  const growth = v.growth ?? -(spec.radius / (spec.refreshMs / 1000));
  emit({
    kind: "SPAWN_ZONE",
    zoneKind: spec.kind,
    x: spec.x,
    y: spec.y,
    radius: spec.radius,
    growth,
    xdir: 0,
    ydir: 0,
    bounce: false,
    r: v.r,
    g: v.g,
    b: v.b,
    // target zones penetrate walls so the marker stays visible; everything
    // else (death, fortress, teleport, win, ball) uses normal collision.
    penetrates: spec.kind === "target",
  });
}

/** Exposed so tests can drive a single tick with a fixed clock. */
export function zoneTick(nowMs: number = Date.now()): void {
  const expired: string[] = [];
  for (const state of zones.values()) {
    const { spec } = state;
    if (spec.ttlMs !== undefined && nowMs - state.registeredAt >= spec.ttlMs) {
      expired.push(spec.id);
      continue;
    }
    if (nowMs - state.lastEmittedAt >= spec.refreshMs) {
      emitVisual(state);
      state.lastEmittedAt = nowMs;
    }
  }
  for (const id of expired) unregisterZone(id);
}

export function registerZoneTicker(): void {
  register({ name: "zones", everyMs: 100, tick: () => zoneTick() });
}

/** Test-only. */
export function resetZones(): void {
  zones.clear();
  counter = 0;
}
