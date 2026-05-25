// triage — emergency heal-self. Very fast cooldown, mid amount. The
// "panic button" pick for low-rubber moments.

import { healSelf } from "../families/heal-self.js";

export const triage = healSelf({
  id: "triage",
  display: "Emergency rubber bump — short cooldown.",
  manaCost: 22,
  cooldownSec: 10,
  rubberAmount: 15,
  notifyText: "Triaged.",
});
