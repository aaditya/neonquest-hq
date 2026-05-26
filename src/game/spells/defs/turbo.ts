// turbo — CP18b rewrite.
//
// CP17 verdict: per-player CYCLE_BRAKE doesn't exist on 0.2.9_alpha. The
// brake-flip mechanic (-40 reverse-deceleration) was a silent no-op for
// every cast since launch. CP18b retargets turbo onto a TELEPORT primitive
// that the engine DOES accept (`TELEPORT <player> <x> <y>`).
//
// New mechanic — "boost trail":
//
//   On cast, the caster's current position becomes a tracked turbo. While
//   the turbo lives (TURBO_DURATION_MS), a ticker runs on the unified loop:
//
//     1. Read the caster's latest position.
//     2. Compute heading from the delta against the last sampled position
//        we recorded *for this turbo*. We track our own baseline so the
//        teleport pulse doesn't pollute the heading on the next tick
//        (post-teleport position would otherwise look like organic motion).
//     3. If the caster has moved at least MIN_DELTA units, emit
//        TELEPORT(caster, current + heading * STEP). Update the baseline
//        to the teleport destination.
//
// A small target-coloured zone is registered through the CP18a zone
// registry at the cast point as a visual "starting block" marker. The
// zone has TTL = TURBO_DURATION_MS and is purely decorative — the
// teleport mechanic runs from the turbo ticker, not zone callbacks. This
// gives spectators a visible cue for where a turbo was thrown.
//
// Cleanup paths:
//   * Turbo state expires when now >= expiresAt (cleared by ticker).
//   * Round boundary: session.onRoundStarted → clearAllZones() clears the
//     visual; the ticker's own expiry handles the state map.
//   * Player leave: the next ticker pass finds an unknown player and
//     drops the entry.

import { emit } from "../../../armagetron/commands.js";
import { register } from "../../../runtime/tick.js";
import { getPosition } from "../../positions.js";
import { registerZone } from "../../zones/index.js";
import { notify } from "../effects/index.js";
import { log } from "../../../log.js";
import type { EffectFn, SpellDef } from "../types.js";

const TURBO_DURATION_MS = 4_000;
/** Distance per teleport pulse, Armagetron grid units. */
const STEP = 8;
/** Minimum organic displacement before a pulse fires. Filters jitter and
 *  guarantees we have a real heading to extrapolate. */
const MIN_DELTA = 0.5;
/** Visual marker radius. Stationary at the cast point. */
const VISUAL_RADIUS = 6;

interface TurboState {
  caster: string;
  expiresAt: number;        // wall-ms
  baselineX: number;        // last position we've "consumed" for heading
  baselineY: number;
}

const active = new Map<string, TurboState>();

function castTurbo(caster: string): void {
  const now = Date.now();
  const pos = getPosition(caster);
  // No PLAYER_GRIDPOS has landed yet — refuse rather than fire from (0,0).
  // The cast pipeline already verified the caster is onGrid, so this is
  // a rare race (first cast right after spawn).
  if (!pos) {
    log.warn("turbo cast without known position", { caster });
    return;
  }

  active.set(caster, {
    caster,
    expiresAt: now + TURBO_DURATION_MS,
    baselineX: pos.x,
    baselineY: pos.y,
  });

  // Visual breadcrumb — purely decorative. Cyan-leaning palette to
  // distinguish from yellow loot anchors and red death zones.
  registerZone({
    kind: "target",
    x: pos.x,
    y: pos.y,
    radius: VISUAL_RADIUS,
    owner: caster,
    ttlMs: TURBO_DURATION_MS,
    refreshMs: 500,
    visual: { r: 4, g: 12, b: 15 },
  });
}

const castEffect: EffectFn = (ctx) => {
  castTurbo(ctx.caster);
};

export const turbo: SpellDef = {
  id: "turbo",
  category: "buff",
  manaCost: 20,
  cooldownSec: 12,
  targeting: "self",
  effects: [
    castEffect,
    notify("Turbo! Heading-locked boost for the next 4s."),
  ],
  display: "TELEPORT-pulse boost along your heading for 4s.",
};

export function turboTick(nowMs: number = Date.now()): void {
  for (const [caster, state] of active) {
    if (nowMs >= state.expiresAt) {
      active.delete(caster);
      continue;
    }
    const pos = getPosition(caster);
    if (!pos) continue; // player no longer reporting position
    const dx = pos.x - state.baselineX;
    const dy = pos.y - state.baselineY;
    const len = Math.hypot(dx, dy);
    if (len < MIN_DELTA) continue;
    const nx = dx / len;
    const ny = dy / len;
    const tx = Math.round(pos.x + nx * STEP);
    const ty = Math.round(pos.y + ny * STEP);
    emit({ kind: "TELEPORT", player: caster, x: tx, y: ty });
    // Update baseline to the teleport destination so next tick's delta
    // measures post-teleport organic motion, not the teleport jump.
    state.baselineX = tx;
    state.baselineY = ty;
  }
}

export function registerTurboTicker(): void {
  // 100ms ≈ matches PLAYER_GRIDPOS cadence (~3 Hz); finer granularity
  // would just pulse before a new position arrives.
  register({ name: "turbo", everyMs: 100, tick: () => turboTick() });
}

/** Test-only. */
export function resetTurboState(): void {
  active.clear();
}

/** Test-only: peek at the active turbo set. */
export function _activeTurbos(): readonly string[] {
  return [...active.keys()];
}
