// heal — first heal-self variant. Mid-cost, mid-cooldown rubber refresh.

import { healSelf } from "../families/heal-self.js";

export const heal = healSelf({
  id: "heal",
  display: "Top up rubber.",
  manaCost: 35,
  cooldownSec: 20,
  rubberAmount: 20,
  notifyText: "Rubber restored.",
});
