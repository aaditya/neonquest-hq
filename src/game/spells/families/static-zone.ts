// static-zone family (CP16) — attack-zone spells that drop a stationary
// death zone at the caster's position. Inverse of `projectile`: no
// outward velocity, larger radius, slower shrink. Designed for area
// denial — rally points, choke points, escape blockers.
//
// Locked to category "attack-zone" + targeting "aoe-at-caster". Variants
// tune radius, shrink rate, mana, cooldown, optional level gate.

import { notify, spawnZone } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export interface StaticZoneVariant {
  id: string;
  display: string;
  manaCost: number;
  cooldownSec: number;
  radius: number;
  /** Per-second radius change. Negative = shrinks. */
  growth: number;
  notifyText: string;
  levelGate?: number;
}

export function staticZone(v: StaticZoneVariant): SpellDef {
  return {
    id: v.id,
    category: "attack-zone",
    manaCost: v.manaCost,
    cooldownSec: v.cooldownSec,
    ...(v.levelGate !== undefined ? { levelGate: v.levelGate } : {}),
    targeting: "aoe-at-caster",
    effects: [
      spawnZone({ radius: v.radius, growth: v.growth, outwardVelocity: 0 }),
      notify(v.notifyText),
    ],
    display: v.display,
  };
}
