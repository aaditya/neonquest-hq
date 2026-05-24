// drop-table is pure: given a player level and a deterministic random
// source, it returns either an ItemDef or null. We test the chance math
// directly via dropChances() and the roll order via rollLoot() with a
// scripted random sequence.

import { describe, expect, it } from "vitest";
import { dropChances, rollLoot } from "../src/game/loot/drop-table.js";

function scripted(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i] ?? 1;
    i++;
    return v;
  };
}

describe("dropChances", () => {
  it("returns one entry per droppable item in registry order", () => {
    const ids = dropChances(1).map((e) => e.def.id);
    expect(ids).toEqual(["potion-rainbow", "potion-red", "potion-brown"]);
  });

  it("at L1 every item is at its peak base rate (scaled = 1)", () => {
    const chances = Object.fromEntries(dropChances(1).map((e) => [e.def.id, e.chance]));
    expect(chances["potion-rainbow"]).toBeCloseTo(0.95, 5);
    expect(chances["potion-red"]).toBeCloseTo(0.5, 5);
    expect(chances["potion-brown"]).toBeCloseTo(0.3, 5);
  });

  it("decays chance linearly above the item's dropLevel", () => {
    // rainbow (dropLevel=1) at L1000: 0.95 * (1/1000) = 0.00095
    const c1000 = Object.fromEntries(dropChances(1000).map((e) => [e.def.id, e.chance]));
    expect(c1000["potion-rainbow"]).toBeCloseTo(0.00095, 6);
    expect(c1000["potion-red"]).toBeCloseTo(0.0025, 6);   // 0.5 * 5/1000
    expect(c1000["potion-brown"]).toBeCloseTo(0.006, 6);  // 0.3 * 20/1000
  });

  it("at the item's dropLevel chance is still the peak base rate", () => {
    const c20 = Object.fromEntries(dropChances(20).map((e) => [e.def.id, e.chance]));
    // brown is right at its peak
    expect(c20["potion-brown"]).toBeCloseTo(0.3, 5);
    // rainbow + red are well past their peaks
    expect(c20["potion-rainbow"]).toBeCloseTo(0.95 / 20, 6);
    expect(c20["potion-red"]).toBeCloseTo(0.5 * 5 / 20, 6);
  });

  it("clamps player level to >=1 (so L0 doesn't divide by zero)", () => {
    const c0 = dropChances(0);
    expect(c0[0]?.chance).toBeCloseTo(0.95, 5);
  });
});

describe("rollLoot", () => {
  it("returns rainbow when its independent roll hits", () => {
    // u₁ = 0.5 < 0.95 → rainbow at L1
    const def = rollLoot(1, scripted([0.5]));
    expect(def?.id).toBe("potion-rainbow");
  });

  it("falls through to the next item when the prior misses", () => {
    // u₁ = 0.99 >= 0.95 (skip rainbow), u₂ = 0.3 < 0.5 (take red)
    const def = rollLoot(1, scripted([0.99, 0.3]));
    expect(def?.id).toBe("potion-red");
  });

  it("returns null when every roll misses", () => {
    const def = rollLoot(1, scripted([0.99, 0.99, 0.99]));
    expect(def).toBeNull();
  });

  it("at L1000 with all misses returns null", () => {
    // All u=0.5 which is >> any chance at L1000
    const def = rollLoot(1000, scripted([0.5, 0.5, 0.5]));
    expect(def).toBeNull();
  });

  it("statistical: rainbow drop rate at L1 is ~95%", () => {
    let rainbows = 0;
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      if (rollLoot(1)?.id === "potion-rainbow") rainbows++;
    }
    expect(rainbows / N).toBeGreaterThan(0.93);
    expect(rainbows / N).toBeLessThan(0.97);
  });

  it("statistical: rainbow drop rate at L1000 is ~0.1%", () => {
    let rainbows = 0;
    const N = 50_000;
    for (let i = 0; i < N; i++) {
      if (rollLoot(1000)?.id === "potion-rainbow") rainbows++;
    }
    // Expected 0.095%. Allow generous range — Math.random variance at 50k.
    expect(rainbows / N).toBeLessThan(0.005);
  });
});
