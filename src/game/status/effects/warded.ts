// warded (buff) — flag carried by recently-warded players. Counter logic
// reads this when deciding whether a "weaken" or "echo" action also nudges
// the holder. No engine integration yet; the flavor message is the only
// visible behaviour until the richer counter actions land.

import { sayTo } from "../../../armagetron/commands.js";
import { spell as spellC, info } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

export const warded: StatusDef = {
  id: "warded",
  category: "buff",
  name: "Warded",
  defaultDurationMs: 2_500,
  dispellable: true,
  stacking: "refresh",

  onApply(player) {
    sayTo(player, spellC("Ward in place."));
  },
  onExpire(player) {
    sayTo(player, info("Ward dissipates."));
  },
};
