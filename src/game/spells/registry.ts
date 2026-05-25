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

// CP11 — second content sprint. Three family templates seeded with multiple
// variants each, proving the parametric path toward the 2000-spell catalog.
// Family files live in src/game/spells/families/.
//
//   projectile  → dart, bolt (refactored), shard, lance, javelin
//   dot-applier → hex-of-decay (refactored), bleeding-curse, mana-blight, contagion
//   buff-self   → dash, bulwark, phase-shift (all refactored),
//                 adrenaline, iron-skin, blur, second-wind
import { adrenaline } from "./defs/adrenaline.js";
import { bleedingCurse } from "./defs/bleeding-curse.js";
import { blur } from "./defs/blur.js";
import { contagion } from "./defs/contagion.js";
import { dart } from "./defs/dart.js";
import { ironSkin } from "./defs/iron-skin.js";
import { javelin } from "./defs/javelin.js";
import { lance } from "./defs/lance.js";
import { manaBlight } from "./defs/mana-blight.js";
import { secondWind } from "./defs/second-wind.js";
import { shard } from "./defs/shard.js";

// CP16 — third content sprint. Three more family templates push the
// catalog from 30 to 43 spells. heal-self refactors `heal`; cc-applier
// refactors `binding-coil` + `snare`; static-zone refactors `minefield`.
//
//   heal-self   → heal (refactored), mend, triage, regenerate
//   cc-applier  → binding-coil (refactored), snare (refactored),
//                 hush, disorient, web, paralyze, silence-veil, chaos-touch
//   static-zone → minefield (refactored), tarpit, smolder, crater
import { chaosTouch } from "./defs/chaos-touch.js";
import { crater } from "./defs/crater.js";
import { disorient } from "./defs/disorient.js";
import { hush } from "./defs/hush.js";
import { mend } from "./defs/mend.js";
import { paralyze } from "./defs/paralyze.js";
import { regenerate } from "./defs/regenerate.js";
import { silenceVeil } from "./defs/silence-veil.js";
import { smolder } from "./defs/smolder.js";
import { tarpit } from "./defs/tarpit.js";
import { triage } from "./defs/triage.js";
import { web } from "./defs/web.js";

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
  // CP11 — projectile family expansion
  dart, shard, lance, javelin,
  // CP11 — dot-applier family expansion
  bleedingCurse, manaBlight, contagion,
  // CP11 — buff-self family expansion
  adrenaline, ironSkin, blur, secondWind,
  // CP16 — heal-self family expansion
  mend, triage, regenerate,
  // CP16 — cc-applier family expansion
  hush, disorient, web, paralyze, silenceVeil, chaosTouch,
  // CP16 — static-zone family expansion
  tarpit, smolder, crater,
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
