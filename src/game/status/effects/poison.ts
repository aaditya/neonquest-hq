// poison — slow rubber drain over time. Every second, push the affected
// player's CYCLE_RUBBER down by 1. Reset to freestyle default on expire via
// the next round's everytime.cfg re-INCLUDE (we don't track the exact pre-
// poison value, so we rely on the round boundary).
//
// Engine integration is speculative: the per-player command syntax is
// assumed. If the engine rejects `CYCLE_RUBBER <name> <value>` we'll see
// the rejection in docker compose logs and switch to a zone-mediated
// implementation.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const DRAIN_PER_TICK = 1;
// Tracked floor — clamps how low poison can take the player's rubber on its
// own. Real death-by-poison is intentional but should require sustained
// exposure, not a one-shot.
const FLOOR = 3;

const currentRubber = new Map<string, number>();

export const poison: StatusDef = {
  id: "poison",
  category: "dot",
  name: "Poisoned",
  defaultDurationMs: 8_000,
  dispellable: true,
  stacking: "stack",
  tickEveryMs: 1000, // 1s between drain ticks

  onApply(player) {
    currentRubber.set(player, 50); // pessimistic assumption of freestyle baseline
    sayTo(player, err("You are poisoned — rubber draining."));
  },

  onTick(player) {
    const cur = currentRubber.get(player) ?? 50;
    const next = Math.max(FLOOR, cur - DRAIN_PER_TICK);
    currentRubber.set(player, next);
    emit({ kind: "CYCLE_RUBBER_PLAYER", player, value: next });
  },

  onExpire(player) {
    currentRubber.delete(player);
    sayTo(player, warn("Poison wears off."));
  },
};
