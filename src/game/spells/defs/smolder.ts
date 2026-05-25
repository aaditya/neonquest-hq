// smolder — small, short-lived static zone. Cheap area denial that
// punishes opponents who linger but won't hold a position for long.

import { staticZone } from "../families/static-zone.js";

export const smolder = staticZone({
  id: "smolder",
  display: "Small, short-lived static zone — cheap and reactive.",
  manaCost: 16,
  cooldownSec: 7,
  radius: 7,
  growth: -1.2,
  notifyText: "Smolder lit.",
});
