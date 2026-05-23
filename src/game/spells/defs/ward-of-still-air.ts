// ward-of-still-air — the seed counter-spell.
//
// Intercepts incoming projectile + AoE attacks; negates them. Instant so
// it can resolve same-tick (counters can't wait out a cast window). Mana
// cost defaults to 40 if nothing is countered; the counter effect refunds
// the difference if a real intercept fires (per the proportional rule).

import { counter, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const wardOfStillAir: SpellDef = {
  id: "ward",
  category: "counter",
  manaCost: 40,
  cooldownSec: 5,
  targeting: "self",
  instant: true,
  counters: {
    categories: ["attack-projectile", "attack-aoe", "attack-targeted", "attack-zone"],
    action: "negate",
    manaCostFraction: 0.7,
  },
  effects: [
    counter(),
    notify("Ward up."),
  ],
  display: "Negate an incoming attack within its interrupt window.",
};
