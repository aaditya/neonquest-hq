import { describe, expect, it } from "vitest";
import { getSpell, listSpells, SPELLS } from "../src/game/spells/registry.js";
import { ALL_CATEGORIES } from "../src/game/spells/categories.js";
import { validateCast } from "../src/game/spells/cast.js";

describe("spell registry", () => {
  it("retains the CP1–CP3 seed set", () => {
    for (const id of ["fireball", "heal", "turbo", "ward"]) {
      expect(SPELLS[id], `${id} missing`).toBeDefined();
    }
  });

  it("includes the CP7 content sprint additions", () => {
    const expected = [
      "bolt", "minefield", "execute", "rend", "mana-leech",
      "hex-of-decay", "mind-spike", "mark-of-doom",
      "binding-coil", "snare",
      "dash", "bulwark", "phase-shift",
      "antidote", "reflect-shield",
    ];
    for (const id of expected) {
      expect(SPELLS[id], `${id} missing`).toBeDefined();
    }
  });

  it("includes the CP11 family-template additions", () => {
    const expected = [
      // projectile family
      "dart", "shard", "lance", "javelin",
      // dot-applier family
      "bleeding-curse", "mana-blight", "contagion",
      // buff-self family
      "adrenaline", "iron-skin", "blur", "second-wind",
    ];
    for (const id of expected) {
      expect(SPELLS[id], `${id} missing`).toBeDefined();
    }
  });

  it("includes the CP16 family-wave additions", () => {
    const expected = [
      // heal-self family
      "mend", "triage", "regenerate",
      // cc-applier family
      "hush", "disorient", "web", "paralyze", "silence-veil", "chaos-touch",
      // static-zone family
      "tarpit", "smolder", "crater",
    ];
    for (const id of expected) {
      expect(SPELLS[id], `${id} missing`).toBeDefined();
    }
  });

  it("cc-applier variants all sit in the control category", () => {
    const ids = ["binding-coil", "snare", "hush", "disorient", "web", "paralyze", "silence-veil", "chaos-touch"];
    for (const id of ids) {
      expect(SPELLS[id]!.category, `${id} not control`).toBe("control");
    }
  });

  it("static-zone variants all sit in attack-zone with aoe-at-caster", () => {
    const ids = ["minefield", "tarpit", "smolder", "crater"];
    for (const id of ids) {
      expect(SPELLS[id]!.category, `${id} category`).toBe("attack-zone");
      expect(SPELLS[id]!.targeting, `${id} targeting`).toBe("aoe-at-caster");
    }
  });

  it("projectile family variants share category but differ on tuning", () => {
    const ids = ["dart", "bolt", "shard", "lance", "javelin"];
    const defs = ids.map((id) => SPELLS[id]!);
    for (const d of defs) expect(d.category).toBe("attack-projectile");
    const distinctCosts = new Set(defs.map((d) => d.manaCost));
    expect(distinctCosts.size).toBeGreaterThan(1);
  });

  it("the catalog reaches at least 42 spells (after CP16)", () => {
    expect(listSpells().length).toBeGreaterThanOrEqual(42);
  });

  it("listSpells returns a stable array", () => {
    const a = listSpells().map((s) => s.id);
    const b = listSpells().map((s) => s.id);
    expect(a).toEqual(b);
  });

  it("every spell declares a category from the canonical list", () => {
    const valid = new Set<string>(ALL_CATEGORIES);
    for (const s of listSpells()) {
      expect(s.category, `${s.id} missing category`).toBeTruthy();
      expect(valid.has(s.category), `${s.id} category ${s.category} not in ALL_CATEGORIES`).toBe(true);
    }
  });

  it("every spell has positive manaCost and non-negative cooldown", () => {
    for (const s of listSpells()) {
      expect(s.manaCost, `${s.id} manaCost`).toBeGreaterThan(0);
      expect(s.cooldownSec, `${s.id} cooldownSec`).toBeGreaterThanOrEqual(0);
    }
  });

  it("every spell has at least one effect", () => {
    for (const s of listSpells()) {
      expect(s.effects.length, `${s.id} has no effects`).toBeGreaterThan(0);
    }
  });

  it("counter spells declare a counters config with at least one category", () => {
    for (const s of listSpells()) {
      if (s.category !== "counter") continue;
      expect(s.counters, `${s.id} missing counters config`).toBeDefined();
      expect(s.counters!.categories.length).toBeGreaterThan(0);
    }
  });

  it("getSpell returns undefined for unknown ids", () => {
    expect(getSpell("nope")).toBeUndefined();
  });

  it("covers at least 12 of the 17 categories with content", () => {
    const seen = new Set(listSpells().map((s) => s.category));
    expect(seen.size).toBeGreaterThanOrEqual(12);
  });
});

describe("validateCast", () => {
  const fireball = SPELLS["fireball"]!;

  it("rejects when the caster is not on the grid", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 100 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: false,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/on the grid/i);
  });

  it("rejects when the cooldown is still active", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 100 },
      cooldownExpiresAt: 110,
      nowSec: 105,
      isOnGrid: true,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/cooldown/i);
  });

  it("rejects when mana is insufficient", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 1 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/mana/i);
  });

  it("rejects when level is below the gate", () => {
    const r = validateCast({
      spell: { ...fireball, levelGate: 5 },
      player: { level: 1, mana: 100 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/level/i);
  });

  it("passes when everything is satisfied", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 100 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
    });
    expect(r.ok).toBe(true);
  });
});
