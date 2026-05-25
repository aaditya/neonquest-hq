// shard — mid projectile. Slightly bigger than bolt with a longer fade.

import { projectile } from "../families/projectile.js";

export const shard = projectile({
  id: "shard",
  display: "Crystal shard — bigger than bolt, lingers a beat longer.",
  manaCost: 25,
  cooldownSec: 5,
  radius: 8,
  growth: -1.5,
  outwardVelocity: 55,
  flavor: "{caster} hurls a shard at {target}!",
});
