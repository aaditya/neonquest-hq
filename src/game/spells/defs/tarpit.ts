// tarpit — medium static zone with a slow shrink. Sticky area denial
// that fades faster than a minefield but cheaper to drop.

import { staticZone } from "../families/static-zone.js";

export const tarpit = staticZone({
  id: "tarpit",
  display: "Medium static zone — moderate radius, slow fade.",
  manaCost: 30,
  cooldownSec: 14,
  radius: 12,
  growth: -0.2,
  notifyText: "Tarpit set.",
});
