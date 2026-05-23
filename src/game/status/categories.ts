// The five canonical status categories. Used for counter targeting
// (purify(category), applyImmunity(category, ...)), balance review, and
// /status grouping. See `neonquest_roadmap.md` § "Status system v2".

export type StatusCategory =
  | "dot"      // periodic drain — poison, mana-burn, bleed
  | "cc"       // hard control — silenced, rooted
  | "debuff"   // soft impairment — slowed, confused
  | "buff"     // self-improvement — overclock, warded, phased
  | "hex";     // special / one-shot — doom, marked

export const ALL_STATUS_CATEGORIES: readonly StatusCategory[] = [
  "dot", "cc", "debuff", "buff", "hex",
] as const;
