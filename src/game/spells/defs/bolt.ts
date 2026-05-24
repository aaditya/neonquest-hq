// bolt — fast, small projectile-style zone aimed at a random opponent.
// Smaller radius + steeper shrink + higher outward velocity than fireball.

import { announce, spawnZone } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const bolt: SpellDef = {
  id: "bolt",
  category: "attack-projectile",
  manaCost: 20,
  cooldownSec: 4,
  targeting: "aoe-at-target",
  effects: [
    spawnZone({ radius: 6, growth: -2.0, outwardVelocity: 60 }),
    announce("{caster} fires a bolt at {target}!"),
  ],
  display: "Fast, narrow projectile-style death zone.",
};
