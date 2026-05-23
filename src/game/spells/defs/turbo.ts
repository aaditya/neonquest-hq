// turbo — per-caster brake-to-boost.
//
// Sets the caster's CYCLE_BRAKE to a negative value, which flips the engine's
// brake mechanic so holding the brake button accelerates them instead of
// decelerating. Only the caster is affected — everyone else's brake stays
// at the freestyle baseline (30, deceleration).
//
// Per-player physics overrides don't get reset by the round-boundary
// freestyle.sty re-INCLUDE the way global ones do. We track active turbos
// and clear them explicitly on round start (see clearAllTurbos below, wired
// into session.onRoundStarted).

import { emit } from "../../../armagetron/commands.js";
import { modifyBrakePlayer, notify } from "../effects/index.js";
import type { EffectFn, SpellDef } from "../types.js";

const BOOST_BRAKE = -40;
const BASELINE_BRAKE = 30;

const active = new Set<string>();

const trackCaster: EffectFn = (ctx) => {
  active.add(ctx.caster);
};

export const turbo: SpellDef = {
  id: "turbo",
  category: "buff",
  manaCost: 20,
  cooldownSec: 12,
  targeting: "self",
  effects: [
    modifyBrakePlayer(BOOST_BRAKE),
    trackCaster,
    notify("Turbo! Hold brake to accelerate."),
  ],
  display: "Per-player brake-to-boost. Hold brake for extra speed until round end.",
};

export function clearAllTurbos(): void {
  for (const player of active) {
    emit({ kind: "CYCLE_BRAKE_PLAYER", player, value: BASELINE_BRAKE });
  }
  active.clear();
}

/** Test-only: drop the active set without emitting commands. */
export function resetTurboState(): void {
  active.clear();
}
