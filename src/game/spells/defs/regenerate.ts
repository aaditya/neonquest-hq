// regenerate — level-gated heavy heal-self. The expensive late-game
// version of mend / heal / triage — biggest rubber jump in the family.

import { healSelf } from "../families/heal-self.js";

export const regenerate = healSelf({
  id: "regenerate",
  display: "Massive rubber refresh — level-gated, long cooldown.",
  manaCost: 55,
  cooldownSec: 35,
  rubberAmount: 40,
  notifyText: "Regenerating.",
  levelGate: 30,
});
