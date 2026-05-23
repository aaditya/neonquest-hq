// silenced (cc) — hard block on casting. Validated by cast.ts via the
// data-driven gates scan; no engine integration needed beyond the message.

import { sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

export const silenced: StatusDef = {
  id: "silenced",
  category: "cc",
  name: "Silenced",
  defaultDurationMs: 5_000,
  dispellable: true,
  stacking: "refresh",
  gates: { cantCast: true },

  onApply(player) {
    sayTo(player, err("Silenced — you cannot cast."));
  },
  onExpire(player) {
    sayTo(player, warn("Silence breaks."));
  },
};
