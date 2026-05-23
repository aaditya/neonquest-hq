import { describe, expect, it } from "vitest";
import { getSpell, listSpells, SPELLS } from "../src/game/spells/registry.js";
import { validateCast } from "../src/game/spells/cast.js";

describe("spell registry", () => {
  it("indexes the MVP spells + ward by id", () => {
    expect(Object.keys(SPELLS).sort()).toEqual(["fireball", "heal", "turbo", "ward"]);
  });

  it("listSpells returns a stable array", () => {
    const a = listSpells().map((s) => s.id);
    const b = listSpells().map((s) => s.id);
    expect(a).toEqual(b);
    expect(a).toEqual(expect.arrayContaining(["fireball", "turbo", "heal", "ward"]));
  });

  it("every spell declares a category", () => {
    for (const s of listSpells()) {
      expect(s.category, `${s.id} missing category`).toBeTruthy();
    }
  });

  it("getSpell returns undefined for unknown ids", () => {
    expect(getSpell("nope")).toBeUndefined();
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
