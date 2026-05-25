// second-wind — level-gated long-duration overclock buff on self. The
// expensive late-game version of dash / adrenaline.

import { buffSelf } from "../families/buff-self.js";

export const secondWind = buffSelf({
  id: "second-wind",
  display: "Extended overclock — 15 seconds. Level-gated.",
  category: "buff",
  status: "overclock",
  manaCost: 55,
  cooldownSec: 30,
  durationMs: 15_000,
  notifyText: "Second wind!",
  levelGate: 30,
});
