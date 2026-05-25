// turbo — per-caster brake-to-boost. (KNOWN BROKEN on 0.2.9_alpha.)
//
// Intent: set the caster's CYCLE_BRAKE to a negative value, which flips
// the engine's brake mechanic so holding the brake button accelerates
// them instead of decelerating. Only the caster is affected — everyone
// else's brake stays at the freestyle baseline (30, deceleration).
//
// CP17 finding (2026-05-25): codefossa/armagetronad 0.2.9_alpha REJECTS
// the per-player CYCLE_BRAKE form with "Input error reading CYCLE_BRAKE:
// invalid format." The spell currently runs without effect — players
// pay mana, the cooldown sets, but the engine ignores the brake flip.
// The fix is zone-mediated: rewrite turbo to spawn a self-anchored
// `target` zone that applies an overclock-style status while the
// caster is inside it. Tracked for CP18+.
//
// Per-player physics overrides don't get reset by the round-boundary
// freestyle.sty re-INCLUDE the way global ones do. clearAllTurbos
// remains so the eventual fix can hook into the same lifecycle.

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
