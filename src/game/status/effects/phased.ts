// phased (buff) — short window during which the player is treated as
// out-of-phase. Self-immunises against attack-projectile / attack-aoe at
// apply time so incoming combat spells from this catalog can't tag them.
// Engine doesn't have a literal phase command; the protection comes from
// the immunity layer.

import { setImmune } from "../immunity.js";
import { sayTo } from "../../../armagetron/commands.js";
import { spell as spellC, info } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const PHASE_MS = 3_000;

export const phased: StatusDef = {
  id: "phased",
  category: "buff",
  name: "Phased",
  defaultDurationMs: PHASE_MS,
  dispellable: true,
  stacking: "refresh",

  onApply(player) {
    setImmune(player, "dot", PHASE_MS);
    setImmune(player, "cc", PHASE_MS);
    setImmune(player, "debuff", PHASE_MS);
    sayTo(player, spellC("Phased — out of harm's reach."));
  },
  onExpire(player) {
    sayTo(player, info("You return to phase."));
  },
};
