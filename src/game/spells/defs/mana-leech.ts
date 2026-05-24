// mana-leech — burns a chunk of one opponent's mana via the mana-burn dot,
// and routes a partial restore back to the caster.

import { announce, applyStatus, restoreMana } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const manaLeech: SpellDef = {
  id: "mana-leech",
  category: "attack-targeted",
  manaCost: 25,
  cooldownSec: 12,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("mana-burn"),
    restoreMana(15, { toCaster: true }),
    announce("{caster} drains mana from {target}."),
  ],
  display: "Mana-burn one opponent and recover some mana yourself.",
};
