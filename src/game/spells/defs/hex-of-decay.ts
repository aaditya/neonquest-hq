// hex-of-decay — first dot variant. Single-target poison, cheap.

import { dotApplier } from "../families/dot-applier.js";

export const hexOfDecay = dotApplier({
  id: "hex-of-decay",
  display: "Apply poison to one opponent.",
  status: "poison",
  manaCost: 22,
  cooldownSec: 10,
  targeting: "random-other-on-grid",
  flavor: "{caster} hexes {target} with decay.",
});
