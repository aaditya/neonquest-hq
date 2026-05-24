// potion-red — restores half of the consumer's max mana.

import { restoreMana } from "../../spells/effects/index.js";
import type { ItemDef } from "../types.js";

export const potionRed: ItemDef = {
  id: "potion-red",
  kind: "consumable",
  name: "red potion",
  display: "Restores half of your max mana.",
  // 50 is the freestyle baseline mana cap (config.MANA.BASE_MAX). For now
  // the restore is flat; once items pick up player-derived quality scaling
  // we'll switch to a fraction-of-manaMax effect.
  effects: [restoreMana(50)],
  dropLevel: 5,
  dropBaseRate: 0.5,
};
