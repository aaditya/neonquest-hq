// lance — heavy projectile. Big radius, slower shrink, higher cost.

import { projectile } from "../families/projectile.js";

export const lance = projectile({
  id: "lance",
  display: "Heavy lance — big radius, slow shrink, expensive.",
  manaCost: 40,
  cooldownSec: 9,
  radius: 12,
  growth: -1.0,
  outwardVelocity: 50,
  flavor: "{caster} drives a lance through {target}!",
});
