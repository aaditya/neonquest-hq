// confused (debuff) — single-target spells re-roll random-other-on-grid at
// resolve time. Validated by cast.ts via the data-driven gates scan.

import { sayTo } from "../../../armagetron/commands.js";
import { warn, info } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

export const confused: StatusDef = {
  id: "confused",
  category: "debuff",
  name: "Confused",
  defaultDurationMs: 6_000,
  dispellable: true,
  stacking: "refresh",
  gates: { randomTargeting: true },

  onApply(player) {
    sayTo(player, warn("Confused — your aim wanders."));
  },
  onExpire(player) {
    sayTo(player, info("Confusion clears."));
  },
};
