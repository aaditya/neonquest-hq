// Loot drop probability — pure functions, no I/O.
//
// Each droppable ItemDef declares `dropLevel` + `dropBaseRate`. For a given
// player level the per-pickup chance of that item is:
//
//   chance = dropBaseRate * min(1, dropLevel / max(playerLevel, 1))
//
// Items are rolled INDEPENDENTLY in registry order — the first roll that
// hits wins. This naturally prioritises rare / "designed for me" items on
// overlap and degrades gracefully at high levels (high-level players see
// mostly nothing).
//
// Worked example with the CP6 catalog at L1:
//   potion-rainbow (base 0.95, dropLevel 1)  → 0.95 hit
//   potion-red     (base 0.5,  dropLevel 5)  → 0.5  if rainbow missed
//   potion-brown   (base 0.3,  dropLevel 20) → 0.3  if both missed
// → rainbow 95%, red 2.5%, brown 0.75%, nothing 1.75%.
//
// At L1000:
//   rainbow 0.095%, red 0.25%, brown 0.6%, nothing ~99%.

import { listItems } from "../items/registry.js";
import type { ItemDef } from "../items/types.js";

export interface DroppableEntry {
  def: ItemDef;
  /** Per-pickup chance for the given player level (0..1). */
  chance: number;
}

/**
 * Compute the per-item chance distribution for the given player level.
 * Exposed for tests + future /loot debug command. The function is pure
 * and does not consume randomness.
 */
export function dropChances(playerLevel: number): DroppableEntry[] {
  const level = Math.max(1, Math.floor(playerLevel));
  const out: DroppableEntry[] = [];
  for (const def of listItems()) {
    if (def.dropLevel === undefined || def.dropBaseRate === undefined) continue;
    const scaled = Math.min(1, def.dropLevel / level);
    out.push({ def, chance: def.dropBaseRate * scaled });
  }
  return out;
}

/**
 * Roll one loot pickup for the given player level. Returns the chosen
 * ItemDef or null for "nothing".
 *
 * `rand` is a function returning U(0,1); defaults to Math.random. Each
 * item gets its own independent draw, so tests can pass a deterministic
 * sequence.
 */
export function rollLoot(
  playerLevel: number,
  rand: () => number = Math.random,
): ItemDef | null {
  for (const entry of dropChances(playerLevel)) {
    if (rand() < entry.chance) return entry.def;
  }
  return null;
}
