// reflect-shield — counter that REFLECTS incoming attacks back at their
// caster, instead of negating them like ward-of-still-air.
//
// Costs slightly more than ward (reflect punishes harder than negate) but
// uses the same proportional manaCostFraction so a successful intercept
// still settles at a fraction of the incoming cost.

import { counter, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const reflectShield: SpellDef = {
  id: "reflect-shield",
  category: "counter",
  manaCost: 50,
  cooldownSec: 8,
  targeting: "self",
  instant: true,
  counters: {
    categories: ["attack-projectile", "attack-aoe", "attack-targeted", "attack-zone"],
    action: "reflect",
    manaCostFraction: 0.7,
  },
  effects: [
    counter(),
    notify("Reflect shield up."),
  ],
  display: "Reflects an incoming attack back at the caster.",
};
