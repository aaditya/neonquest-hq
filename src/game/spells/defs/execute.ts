// execute — guaranteed kill on a random opponent. High mana cost + long
// cooldown keep this as a finisher, not a default attack.

import { announce, killTarget } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const execute: SpellDef = {
  id: "execute",
  category: "attack-targeted",
  manaCost: 80,
  cooldownSec: 30,
  targeting: "random-other-on-grid",
  effects: [
    killTarget(),
    announce("{caster} executes {target}!"),
  ],
  display: "Instantly kill one random opponent. High cost.",
};
