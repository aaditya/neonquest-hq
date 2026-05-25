// projectile family — parametric attack-projectile spells.
//
// A "family" is a function that takes a small variant config and returns a
// fully-formed SpellDef. The roadmap's path to a 2000-spell catalog is ~50
// families × ~40 variants each; this is the first seed, demonstrating the
// pattern. Every projectile is one spawnZone primitive at the picked target,
// with a same-tick announce. Variants tune cost, cooldown, radius, shrink
// rate, outward velocity, and optionally a level gate.

import { announce, spawnZone } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export interface ProjectileVariant {
  id: string;
  display: string;
  manaCost: number;
  cooldownSec: number;
  /** Initial zone radius. */
  radius: number;
  /** Per-second radius change. Negative = shrinks. Stronger negative = faster fade. */
  growth: number;
  /** Outward speed of the zone away from the caster. Must exceed CYCLE_SPEED
   *  (30) so the caster physically can't catch it. */
  outwardVelocity: number;
  /** Announce template; supports {caster} and {target}. */
  flavor: string;
  levelGate?: number;
}

export function projectile(v: ProjectileVariant): SpellDef {
  return {
    id: v.id,
    category: "attack-projectile",
    manaCost: v.manaCost,
    cooldownSec: v.cooldownSec,
    ...(v.levelGate !== undefined ? { levelGate: v.levelGate } : {}),
    targeting: "aoe-at-target",
    effects: [
      spawnZone({ radius: v.radius, growth: v.growth, outwardVelocity: v.outwardVelocity }),
      announce(v.flavor),
    ],
    display: v.display,
  };
}
