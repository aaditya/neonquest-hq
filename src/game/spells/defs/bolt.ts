// bolt — first projectile variant. Fast, small, mid-cost.

import { projectile } from "../families/projectile.js";

export const bolt = projectile({
  id: "bolt",
  display: "Fast, narrow projectile-style death zone.",
  manaCost: 20,
  cooldownSec: 4,
  radius: 6,
  growth: -2.0,
  outwardVelocity: 60,
  flavor: "{caster} fires a bolt at {target}!",
});
