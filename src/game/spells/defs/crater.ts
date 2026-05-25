// crater — level-gated colossal static zone. The biggest static-zone
// variant: huge radius, very slow shrink, lingers for a full round arc.

import { staticZone } from "../families/static-zone.js";

export const crater = staticZone({
  id: "crater",
  display: "Massive static zone — huge radius, lingers.",
  manaCost: 70,
  cooldownSec: 40,
  radius: 28,
  growth: -0.05,
  notifyText: "Crater opens.",
  levelGate: 35,
});
