// iron-skin — brief warded buff on self. Cheaper and shorter than bulwark;
// designed as the rapid-response counter to one incoming dot/cc burst.

import { buffSelf } from "../families/buff-self.js";

export const ironSkin = buffSelf({
  id: "iron-skin",
  display: "Quick ward — 3 seconds, low cooldown.",
  category: "defense",
  status: "warded",
  manaCost: 18,
  cooldownSec: 9,
  durationMs: 3_000,
  notifyText: "Iron skin holds.",
});
