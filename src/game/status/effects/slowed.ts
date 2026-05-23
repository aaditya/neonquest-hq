// slowed (debuff) — drops the caster's per-player CYCLE_SPEED below the
// freestyle baseline. Restored on expire. The freestyle.sty re-INCLUDE at
// round boundaries also resets globally, so this is double-belt.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { warn, info } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const SLOW_SPEED = 18;
const BASELINE_SPEED = 30;

export const slowed: StatusDef = {
  id: "slowed",
  category: "debuff",
  name: "Slowed",
  defaultDurationMs: 6_000,
  dispellable: true,
  stacking: "refresh",

  onApply(player) {
    emit({ kind: "CYCLE_SPEED_PLAYER", player, value: SLOW_SPEED });
    sayTo(player, warn("Slowed — your cycle drags."));
  },
  onExpire(player) {
    emit({ kind: "CYCLE_SPEED_PLAYER", player, value: BASELINE_SPEED });
    sayTo(player, info("Slow fades."));
  },
};
