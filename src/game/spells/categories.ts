// Spell categories — the 17 authoritative buckets every SpellDef must declare.
//
// Categories are the unit of counter-spell targeting and balance review. A
// counter spell intercepts by listing one or more categories; balance reviews
// look at win rates per category. See `neonquest_roadmap.md` §
// "Spell categories" for the full design rationale.

export type SpellCategory =
  | "attack-projectile"
  | "attack-aoe"
  | "attack-targeted"
  | "attack-zone"
  | "debuff"
  | "control"
  | "mobility"
  | "defense"
  | "healing"
  | "buff"
  | "summon"
  | "counter"
  | "utility"
  | "terrain"
  | "meta"
  | "resurrection"
  | "phasing";

export const ALL_CATEGORIES: readonly SpellCategory[] = [
  "attack-projectile",
  "attack-aoe",
  "attack-targeted",
  "attack-zone",
  "debuff",
  "control",
  "mobility",
  "defense",
  "healing",
  "buff",
  "summon",
  "counter",
  "utility",
  "terrain",
  "meta",
  "resurrection",
  "phasing",
] as const;
