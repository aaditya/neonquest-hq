// paralyze — level-gated heavy root. Longer cooldown, higher mana cost,
// longer duration than binding-coil. Late-game CC opener.

import { ccApplier } from "../families/cc-applier.js";

export const paralyze = ccApplier({
  id: "paralyze",
  display: "Heavy single-target root. Level-gated.",
  status: "rooted",
  manaCost: 50,
  cooldownSec: 22,
  targeting: "random-other-on-grid",
  flavor: "{caster} paralyzes {target}!",
  durationMs: 6_000,
  levelGate: 20,
});
