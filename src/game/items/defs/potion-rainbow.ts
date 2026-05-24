// potion-rainbow — grants XP equal to one level at the consumer's current
// level (delta = (2L+1) * 5).
//
// Drop tuning (CP6): designed for new players, so dropLevel = 1 and the
// peak rate is 0.95. As the player's level rises, find chance decays
// linearly — at L1000 the chance per pickup is ~0.095%, matching the
// "rare at endgame" feel.

import { grantLevelXp } from "../../spells/effects/index.js";
import type { ItemDef } from "../types.js";

export const potionRainbow: ItemDef = {
  id: "potion-rainbow",
  kind: "consumable",
  name: "rainbow potion",
  display: "Grants one level's worth of XP at your current level.",
  effects: [grantLevelXp()],
  dropLevel: 1,
  dropBaseRate: 0.95,
};
