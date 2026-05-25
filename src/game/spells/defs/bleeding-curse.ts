// bleeding-curse — single-target bleed dot. Mid mana, mid cooldown.

import { dotApplier } from "../families/dot-applier.js";

export const bleedingCurse = dotApplier({
  id: "bleeding-curse",
  display: "Apply bleed to one opponent.",
  status: "bleed",
  manaCost: 26,
  cooldownSec: 11,
  targeting: "random-other-on-grid",
  flavor: "{caster} opens a wound on {target}.",
});
