// Kill-drop logic — chance-based item drop on kill.

import { createItem } from "../db/repo.js";
import { sayTo } from "../armagetron/commands.js";
import { loot } from "../armagetron/colors.js";
import { DROPS } from "../config.js";
import { active } from "./session.js";

export async function rollKillDrop(predator: string): Promise<void> {
  // Bot predators never fire PLAYER_ENTERED_GRID and have no Player row.
  // createItem would hit a foreign-key violation via the Item.ownerAuth FK.
  if (!active.has(predator)) return;
  if (Math.random() >= DROPS.RED_POTION_ON_KILL_CHANCE) return;
  await createItem({ defId: "potion-red", ownerAuth: predator });
  sayTo(predator, loot("Loot: red potion. /drink red to restore mana."));
}
