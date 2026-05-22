// Lock the visual language. Every category must have a defined style;
// markers must be unique so chat output is parsable; hues must be valid
// Armagetron color codes.

import { describe, expect, it } from "vitest";
import { CATEGORY_STYLE, type SpellCategory } from "../src/game/visual/category-style.js";

const ALL_CATEGORIES: SpellCategory[] = [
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
];

describe("visual category style", () => {
  it("defines a style for every one of the 17 spell categories", () => {
    for (const cat of ALL_CATEGORIES) {
      expect(CATEGORY_STYLE[cat]).toBeDefined();
    }
    expect(Object.keys(CATEGORY_STYLE).length).toBe(17);
  });

  it("hues are valid 0xRRGGBB color codes", () => {
    const re = /^0x[0-9a-fA-F]{6}$/;
    for (const cat of ALL_CATEGORIES) {
      expect(CATEGORY_STYLE[cat]!.hue).toMatch(re);
    }
  });

  it("markers are unique so chat output is unambiguous", () => {
    const seen = new Set<string>();
    for (const cat of ALL_CATEGORIES) {
      const m = CATEGORY_STYLE[cat]!.marker;
      expect(seen.has(m)).toBe(false);
      seen.add(m);
    }
  });

  it("intent classifications are within the allowed set", () => {
    const allowed = new Set(["attack", "control", "support", "movement", "utility", "special"]);
    for (const cat of ALL_CATEGORIES) {
      expect(allowed.has(CATEGORY_STYLE[cat]!.intent)).toBe(true);
    }
  });
});
