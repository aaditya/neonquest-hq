// mark-of-doom — applies the doom hex. Long fuse, undispellable. Eats mana
// and locks the slot for a long cooldown.

import { announce, applyStatus } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const markOfDoom: SpellDef = {
  id: "mark-of-doom",
  category: "debuff",
  manaCost: 50,
  cooldownSec: 30,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("doom"),
    announce("{caster} marks {target} for doom."),
  ],
  display: "Hex one opponent with doom. Cannot be dispelled.",
};
