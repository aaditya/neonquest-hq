// Visual language — the single source of truth for what each spell category
// looks and reads like.
//
// Every spell must consult this table when emitting visuals (zone color,
// chat marker, eventually sound cue). Designers can opt out via an explicit
// `visualOverride` on the SpellDef, but the default flows through here so
// players learn "purple-flash + << = counter category" within the first
// few rounds — pattern recognition over name recognition.
//
// See neonquest_roadmap.md § "Visual language as a design constraint" for
// the why.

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

export interface CategoryStyle {
  /** Inline color code used in chat messages and zone tint. */
  hue: string;
  /** Short ASCII marker prefixed to chat broadcasts. */
  marker: string;
  /** Reference zone-growth shape for spells in this category. -1 means
   *  shrink-per-second; positive means expand. Spells can override. */
  zoneGrowth: number;
  /** Hint to designers: is this category an attack, support, or movement? */
  intent: "attack" | "control" | "support" | "movement" | "utility" | "special";
}

export const CATEGORY_STYLE: Record<SpellCategory, CategoryStyle> = {
  "attack-projectile": { hue: "0xffff00", marker: ">>", zoneGrowth: -1.0, intent: "attack" },
  "attack-aoe":        { hue: "0xff5500", marker: "**", zoneGrowth: -0.5, intent: "attack" },
  "attack-targeted":   { hue: "0xffffff", marker: ">!", zoneGrowth: -2.0, intent: "attack" },
  "attack-zone":       { hue: "0xff0033", marker: "xx", zoneGrowth: -0.2, intent: "attack" },
  debuff:              { hue: "0x88cc00", marker: "~~", zoneGrowth: -0.5, intent: "control" },
  control:             { hue: "0xaa00ff", marker: "!!", zoneGrowth: -2.0, intent: "control" },
  mobility:            { hue: "0x00ddff", marker: "->", zoneGrowth: -1.5, intent: "movement" },
  defense:             { hue: "0x3388ff", marker: "[]", zoneGrowth: -0.3, intent: "support" },
  healing:             { hue: "0x00ff66", marker: "++", zoneGrowth: -0.5, intent: "support" },
  buff:                { hue: "0xffaa00", marker: "^^", zoneGrowth: -0.5, intent: "support" },
  summon:              { hue: "0xaaaaaa", marker: "(o)", zoneGrowth: -0.3, intent: "special" },
  counter:             { hue: "0x9966ff", marker: "<<", zoneGrowth: -2.0, intent: "support" },
  utility:             { hue: "0xee88ff", marker: "??", zoneGrowth: -1.0, intent: "utility" },
  terrain:             { hue: "0x996633", marker: "==", zoneGrowth: -0.1, intent: "special" },
  meta:                { hue: "0xcccccc", marker: "~*", zoneGrowth: -1.0, intent: "utility" },
  resurrection:        { hue: "0xffffaa", marker: "^*", zoneGrowth: -0.3, intent: "support" },
  phasing:             { hue: "0x7755cc", marker: "~|", zoneGrowth: -1.0, intent: "movement" },
};

export function styleFor(category: SpellCategory): CategoryStyle {
  return CATEGORY_STYLE[category];
}
