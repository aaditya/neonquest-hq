// contagion — AoE poison. Targets an enemy and infects everyone in the
// radius. Higher cost / cooldown than the single-target dots; level-gated.

import { dotApplier } from "../families/dot-applier.js";

export const contagion = dotApplier({
  id: "contagion",
  display: "AoE poison around a random opponent.",
  status: "poison",
  manaCost: 45,
  cooldownSec: 18,
  targeting: "aoe-at-target",
  flavor: "{caster} unleashes contagion near {target}!",
  levelGate: 15,
});
