// mana-blight — single-target mana-burn dot. Cheap, fast cooldown — built
// to interrupt high-cost spell rotations by draining the target's pool.

import { dotApplier } from "../families/dot-applier.js";

export const manaBlight = dotApplier({
  id: "mana-blight",
  display: "Drain one opponent's mana over time.",
  status: "mana-burn",
  manaCost: 18,
  cooldownSec: 8,
  targeting: "random-other-on-grid",
  flavor: "{caster} blights {target}'s mana.",
});
