// Static registry of spell defs. Add a new spell by importing its file here.
// At ~200 spells we'll move to a glob-based loader, but explicit imports
// keep the dependency graph readable while we're still mapping out the
// effect catalog.

import type { SpellDef } from "./types.js";

// Existing (CP1–CP3)
import { fireball } from "./defs/fireball.js";
import { turbo } from "./defs/turbo.js";
import { heal } from "./defs/heal.js";
import { wardOfStillAir } from "./defs/ward-of-still-air.js";

// CP7 — first content sprint. Covers 13/17 categories; the remaining four
// (summon / terrain / meta / resurrection) need engine primitives we don't
// have verified yet.
import { antidote } from "./defs/antidote.js";
import { bindingCoil } from "./defs/binding-coil.js";
import { bolt } from "./defs/bolt.js";
import { bulwark } from "./defs/bulwark.js";
import { dash } from "./defs/dash.js";
import { execute } from "./defs/execute.js";
import { hexOfDecay } from "./defs/hex-of-decay.js";
import { manaLeech } from "./defs/mana-leech.js";
import { markOfDoom } from "./defs/mark-of-doom.js";
import { minefield } from "./defs/minefield.js";
import { mindSpike } from "./defs/mind-spike.js";
import { phaseShift } from "./defs/phase-shift.js";
import { reflectShield } from "./defs/reflect-shield.js";
import { rend } from "./defs/rend.js";
import { snare } from "./defs/snare.js";

const ALL: SpellDef[] = [
  // CP1–CP3 seed set
  fireball, turbo, heal, wardOfStillAir,
  // CP7 — projectile / aoe / zone attacks
  bolt, minefield,
  // CP7 — targeted attacks
  execute, rend, manaLeech,
  // CP7 — debuffs (dot / silence / hex)
  hexOfDecay, mindSpike, markOfDoom,
  // CP7 — control
  bindingCoil, snare,
  // CP7 — mobility / defense / phasing
  dash, bulwark, phaseShift,
  // CP7 — utility / counter
  antidote, reflectShield,
];

export const SPELLS: Record<string, SpellDef> = Object.fromEntries(
  ALL.map((s) => [s.id, s]),
);

export function listSpells(): SpellDef[] {
  return [...ALL];
}

export function getSpell(id: string): SpellDef | undefined {
  return SPELLS[id];
}
