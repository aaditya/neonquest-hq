// Item drops and inventory helpers.

import { addItem } from "../db/repo.js";
import { sayTo } from "../armagetron/commands.js";
import { loot } from "../armagetron/colors.js";
import { DROPS } from "../config.js";
import { active } from "./session.js";

export async function rollKillDrop(predator: string): Promise<void> {
  // Bot predators (gdb, gcc, latex, etc.) never fire PLAYER_ENTERED_GRID
  // and have no Player row. addItem would hit a foreign-key violation.
  if (!active.has(predator)) return;
  if (Math.random() >= DROPS.RED_POTION_ON_KILL_CHANCE) return;
  await addItem(predator, "POTION_RED", 1);
  sayTo(predator, loot("Loot: red potion. /drink red to restore mana."));
}

export function describeKind(kind: "POTION_RED" | "POTION_BROWN"): string {
  return kind === "POTION_RED" ? "red potion" : "brown potion";
}
