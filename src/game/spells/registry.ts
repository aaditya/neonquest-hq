// Static registry of spell defs. Add a new spell by importing its file here.
// At ~200 spells we'll move to a glob-based loader, but explicit imports
// keep the dependency graph readable while we're still mapping out the
// effect catalog.

import type { SpellDef } from "./types.js";
import { fireball } from "./defs/fireball.js";
import { turbo } from "./defs/turbo.js";
import { heal } from "./defs/heal.js";
import { wardOfStillAir } from "./defs/ward-of-still-air.js";

const ALL: SpellDef[] = [fireball, turbo, heal, wardOfStillAir];

export const SPELLS: Record<string, SpellDef> = Object.fromEntries(
  ALL.map((s) => [s.id, s]),
);

export function listSpells(): SpellDef[] {
  return [...ALL];
}

export function getSpell(id: string): SpellDef | undefined {
  return SPELLS[id];
}
