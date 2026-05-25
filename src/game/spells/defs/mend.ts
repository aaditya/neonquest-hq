// mend — cheapest heal-self variant. Small rubber bump for quick cycling.

import { healSelf } from "../families/heal-self.js";

export const mend = healSelf({
  id: "mend",
  display: "Quick rubber patch — cheap and frequent.",
  manaCost: 12,
  cooldownSec: 6,
  rubberAmount: 8,
  notifyText: "Mended.",
});
