// Back-compat re-export — the spell engine lives under spells/.
// New code should import from spells/ directly; chat/handlers/cast.ts still
// uses this entry point.

export { cast } from "./spells/cast.js";
export { SPELLS, getSpell, listSpells } from "./spells/registry.js";
export type { SpellDef } from "./spells/types.js";
