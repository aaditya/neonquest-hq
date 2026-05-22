// Pin the scaling matrix at its load-bearing reference values. If anyone
// nudges a constant, this fails loudly. The roadmap doc commits to these
// numbers; the tests are how we keep code and doc honest.

import { describe, expect, it } from "vitest";
import {
  castTime,
  interruptWindow,
  durationMult,
  manaCostMult,
  manaMax,
  xpForLevel,
  levelForXp,
} from "../src/game/scaling/index.js";

function approx(actual: number, expected: number, tolerance = 0.02): boolean {
  if (expected === 0) return Math.abs(actual) < 0.001;
  return Math.abs(actual - expected) / Math.abs(expected) <= tolerance;
}

describe("scaling.castTime", () => {
  it.each([
    [1, 4969],
    [100, 2685],
    [500, 224],
    [1000, 10],
  ])("castTime(L%i) ≈ %i ms", (level, expected) => {
    expect(approx(castTime(level), expected)).toBe(true);
  });

  it("decays monotonically", () => {
    expect(castTime(1)).toBeGreaterThan(castTime(100));
    expect(castTime(100)).toBeGreaterThan(castTime(1000));
  });

  it("clamps negative levels to L0 (returns base)", () => {
    expect(castTime(-50)).toBeCloseTo(5000, 0);
  });
});

describe("scaling.interruptWindow", () => {
  it.each([
    [1, 1988],
    [100, 1074],
    [500, 90],
    [1000, 4],
  ])("interruptWindow(L%i) ≈ %i ms", (level, expected) => {
    expect(approx(interruptWindow(level), expected, 0.03)).toBe(true);
  });

  it("is strictly less than castTime so the cast always has commit runway", () => {
    for (const L of [1, 100, 500, 1000, 10_000]) {
      expect(interruptWindow(L)).toBeLessThan(castTime(L));
    }
  });

  it("is exactly the configured fraction of castTime", () => {
    for (const L of [1, 100, 500, 1000]) {
      const ratio = interruptWindow(L) / castTime(L);
      expect(ratio).toBeCloseTo(0.4, 6);
    }
  });
});

describe("scaling.durationMult", () => {
  it.each([
    [1, 1.005],
    [100, 1.414],
    [500, 2.449],
    [1000, 3.317],
  ])("durationMult(L%i) ≈ %f", (level, expected) => {
    expect(approx(durationMult(level), expected)).toBe(true);
  });
});

describe("scaling.manaCostMult", () => {
  it.each([
    [1, 0.995],
    [100, 0.667],
    [500, 0.286],
    [1000, 0.167],
  ])("manaCostMult(L%i) ≈ %f", (level, expected) => {
    expect(approx(manaCostMult(level), expected, 0.005)).toBe(true);
  });

  it("never reaches zero (hyperbolic floor)", () => {
    expect(manaCostMult(1_000_000)).toBeGreaterThan(0);
  });
});

describe("scaling.manaMax", () => {
  it.each([
    [1, 1001],
    [100, 11_000],
    [500, 251_000],
    [1000, 1_001_000],
  ])("manaMax(L%i) = %i", (level, expected) => {
    expect(manaMax(level)).toBe(expected);
  });
});

describe("scaling.xp", () => {
  it.each([
    [1, 4],
    [100, 40_000],
    [500, 1_000_000],
    [1000, 4_000_000],
  ])("xpForLevel(L%i) = %i", (level, expected) => {
    expect(xpForLevel(level)).toBe(expected);
  });

  it("levelForXp is the inverse threshold", () => {
    for (const L of [0, 1, 10, 100, 500, 1000]) {
      expect(levelForXp(xpForLevel(L))).toBe(L);
    }
  });

  it("levelForXp clamps negative inputs to 0", () => {
    expect(levelForXp(-100)).toBe(0);
  });
});

describe("L1000 'two gods' resource picture", () => {
  it("a L1000 god has 1M mana and a 10ms cast time", () => {
    expect(manaMax(1000)).toBe(1_001_000);
    expect(approx(castTime(1000), 10)).toBe(true);
  });

  it("a L1 mortal needs ~5 seconds to cast — telegraphed for movement counterplay", () => {
    expect(approx(castTime(1), 5000, 0.02)).toBe(true);
  });

  it("L1000 mana cost is ~6× cheaper than L1 (per the matrix)", () => {
    const ratio = manaCostMult(1) / manaCostMult(1000);
    expect(ratio).toBeGreaterThan(5);
    expect(ratio).toBeLessThan(7);
  });
});
