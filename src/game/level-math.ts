// Pure level-curve math. Imported by repo.ts (awardXp) and drink.ts (brown
// potion XP target). No DB or I/O — easy to unit test.

import { XP } from "../config.js";

export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / XP.LEVEL_DIVISOR));
}

export function xpForLevel(level: number): number {
  return level * level * XP.LEVEL_DIVISOR;
}
