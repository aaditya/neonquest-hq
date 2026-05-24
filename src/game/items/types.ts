// Item type model.
//
// ItemDef mirrors SpellDef: declarative record + an effects array of the
// same EffectFn primitives spells use. Items run a CastContext without a
// `spell` field (see src/game/spells/types.ts — `spell` is optional). The
// counter effect rejects no-spell contexts; everything else is spell-
// agnostic and works against items unchanged.

import type { EffectFn } from "../spells/types.js";

export type ItemKind =
  | "consumable"   // single-use, destroyed on consume
  | "wand"         // charge-limited
  | "ring"         // passive (status while equipped) — Phase 4+
  | "weapon"       // modifies basic attacks — Phase 4+
  | "trinket";     // meta (cooldown reduction, mana regen) — Phase 4+

export interface ItemDef {
  /** Stable id. Used as `Item.defId` in the DB. */
  id: string;
  kind: ItemKind;
  /** Human-readable for /inv and crafting messages. */
  name: string;
  /** Short flavor string for help text / item details. */
  display?: string;
  /**
   * Default charges for new items of this def. null/undefined → no charge
   * tracking. Consumables ignore this (destroyed in one use).
   */
  defaultCharges?: number;
  /** Effects run when the item is used. Order matters. */
  effects: EffectFn[];
  /**
   * Loot-drop tuning (CP6). Both must be present for an item to roll from
   * a loot anchor; absent → not droppable.
   *
   *   dropLevel    — player level at/below which this item drops at peak
   *                  rate. Above it, chance decays linearly with level.
   *   dropBaseRate — peak per-pickup chance (0..1) when the player is at
   *                  or below dropLevel.
   *
   * Effective chance per pickup:
   *   chance = dropBaseRate * min(1, dropLevel / max(playerLevel, 1))
   *
   * Items are rolled independently in registry order — the first roll
   * that hits wins. Earlier items get priority on overlap, so put the
   * most exciting drops first.
   */
  dropLevel?: number;
  dropBaseRate?: number;
}
