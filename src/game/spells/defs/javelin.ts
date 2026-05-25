// javelin — level-gated heavy projectile. Largest and longest-lived of the
// projectile family; reserved for mid-late-game casters.

import { projectile } from "../families/projectile.js";

export const javelin = projectile({
  id: "javelin",
  display: "Massive javelin — huge radius, lingers, level-gated.",
  manaCost: 55,
  cooldownSec: 14,
  radius: 16,
  growth: -0.7,
  outwardVelocity: 48,
  flavor: "{caster} hurls a javelin of fire at {target}!",
  levelGate: 25,
});
