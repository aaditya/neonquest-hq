// web — AoE slowed. Catches a cluster of opponents near a focal target;
// pricier than single-target snare for the area effect.

import { ccApplier } from "../families/cc-applier.js";

export const web = ccApplier({
  id: "web",
  display: "AoE slow around a random opponent.",
  status: "slowed",
  manaCost: 38,
  cooldownSec: 16,
  targeting: "aoe-at-target",
  flavor: "{caster} webs the area around {target}!",
});
