// bleed (dot) — faster rubber drain than poison, shorter duration. Visual
// distinction: red splash on apply.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const DRAIN_PER_TICK = 3;
const FLOOR = 1;
const currentRubber = new Map<string, number>();

export const bleed: StatusDef = {
  id: "bleed",
  category: "dot",
  name: "Bleeding",
  defaultDurationMs: 4_000,
  dispellable: true,
  stacking: "stack",
  tickEveryMs: 500,

  onApply(player) {
    currentRubber.set(player, 50);
    sayTo(player, err("Bleeding! Rubber draining fast."));
  },

  onTick(player) {
    const cur = currentRubber.get(player) ?? 50;
    const next = Math.max(FLOOR, cur - DRAIN_PER_TICK);
    currentRubber.set(player, next);
    emit({ kind: "CYCLE_RUBBER_PLAYER", player, value: next });
  },

  onExpire(player) {
    currentRubber.delete(player);
    sayTo(player, warn("Bleeding stops."));
  },
};
