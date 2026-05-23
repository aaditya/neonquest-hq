// marked (hex) — visible tag for "this player will take bonus damage from
// the next attack". The bonus is applied by attack effects that read the
// marked flag at resolve; CP4 ships the flag and the lifecycle, the bonus
// arithmetic lands when marked-aware attack spells are added.

import { sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

export const marked: StatusDef = {
  id: "marked",
  category: "hex",
  name: "Marked",
  defaultDurationMs: 8_000,
  dispellable: false,
  stacking: "refresh",

  onApply(player) {
    sayTo(player, err("You are marked. Next strike hits harder."));
  },
  onExpire(player) {
    sayTo(player, warn("Mark fades."));
  },
};
