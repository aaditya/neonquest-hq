// frost — increases turn delay slightly, making sharp manoeuvres harder.
// CYCLE_DELAY is the cooldown between consecutive turn commands. Default
// freestyle value is 0.1; frost bumps it to 0.2.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { info, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const FROZEN_DELAY = 0.2;
const BASELINE_DELAY = 0.1;

export const frost: StatusDef = {
  id: "frost",
  name: "Frostbitten",
  defaultDurationMs: 10_000,

  onApply(player) {
    emit({ kind: "CYCLE_DELAY_PLAYER", player, value: FROZEN_DELAY });
    sayTo(player, warn("Frost grips your cycle — turns feel sluggish."));
  },

  onExpire(player) {
    emit({ kind: "CYCLE_DELAY_PLAYER", player, value: BASELINE_DELAY });
    sayTo(player, info("Frost releases your cycle."));
  },
};
