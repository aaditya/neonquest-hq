// minefield — persistent slow-shrinking zone at the caster's location.
// Inverse of bolt: large, stationary, lasts the whole round if untouched.
// Great for area denial near party rally points.

import { notify, spawnZone } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const minefield: SpellDef = {
  id: "minefield",
  category: "attack-zone",
  manaCost: 50,
  cooldownSec: 25,
  targeting: "aoe-at-caster",
  effects: [
    spawnZone({ radius: 20, growth: -0.1, outwardVelocity: 0 }),
    notify("Minefield laid."),
  ],
  display: "Drop a large, slow-shrinking death zone at your position.",
};
