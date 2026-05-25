// dart — cheapest projectile. Tiny radius, sharp shrink, low cost / cooldown.

import { projectile } from "../families/projectile.js";

export const dart = projectile({
  id: "dart",
  display: "Cheap, tiny dart — spammable harassment.",
  manaCost: 10,
  cooldownSec: 2,
  radius: 4,
  growth: -3.0,
  outwardVelocity: 70,
  flavor: "{caster} flicks a dart at {target}.",
});
