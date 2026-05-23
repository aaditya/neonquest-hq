// doom (hex) — kills the player on expire. Not dispellable; the only way
// out is killing the caster mid-doom (a future "counter the curse" play),
// dying first (death clears statuses), or the engine-side dispel a hex-
// piercing spell will eventually grant.

import { kill, sayTo } from "../../../armagetron/commands.js";
import { err } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

export const doom: StatusDef = {
  id: "doom",
  category: "hex",
  name: "Doomed",
  defaultDurationMs: 10_000,
  dispellable: false,
  stacking: "ignore",

  onApply(player) {
    sayTo(player, err("You are DOOMED. The clock runs."));
  },
  onExpire(player) {
    sayTo(player, err("Doom claims you."));
    kill(player);
  },
};
