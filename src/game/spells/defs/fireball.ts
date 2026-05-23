import { announce, spawnZone } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const fireball: SpellDef = {
  id: "fireball",
  category: "attack-aoe",
  manaCost: 40,
  cooldownSec: 10,
  targeting: "aoe-at-target",
  effects: [
    spawnZone({ radius: 12, growth: -1.0, outwardVelocity: 45 }),
    announce("{caster} hurls a fireball!"),
  ],
  display: "AoE death zone — outward velocity keeps the caster safe.",
};
