// overclock — temporary speed boost. Used by the brown potion and as a
// "haste" status for movement-focused spells.
//
// Engine integration: per-player CYCLE_SPEED at apply, restored to freestyle
// baseline (30) at expire. The next round boundary's freestyle.sty INCLUDE
// resets globally too, so this is double-belt.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { spell as spellC, info } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const BOOST = 50;
const BASELINE = 30;

export const overclock: StatusDef = {
  id: "overclock",
  category: "buff",
  name: "Overclocked",
  defaultDurationMs: 30_000,
  dispellable: true,
  stacking: "refresh",

  onApply(player) {
    emit({ kind: "CYCLE_SPEED_PLAYER", player, value: BOOST });
    sayTo(player, spellC("Overclock! Speed boost active."));
  },

  onExpire(player) {
    emit({ kind: "CYCLE_SPEED_PLAYER", player, value: BASELINE });
    sayTo(player, info("Overclock fades."));
  },
};
