import { describe, expect, it } from "vitest";
import { levelForXp, xpForLevel } from "../src/game/level-math.js";

describe("level curve (floor(sqrt(xp/5)))", () => {
  it("matches the nq-shadow reference table", () => {
    expect(levelForXp(0)).toBe(0);
    expect(levelForXp(5)).toBe(1);
    expect(levelForXp(125)).toBe(5);
    expect(levelForXp(500)).toBe(10);
    expect(levelForXp(2000)).toBe(20);
    expect(levelForXp(12500)).toBe(50);
  });

  it("xpForLevel is the inverse threshold", () => {
    for (let L = 0; L <= 50; L++) {
      expect(levelForXp(xpForLevel(L))).toBe(L);
    }
  });

  it("rejects negative xp", () => {
    expect(levelForXp(-100)).toBe(0);
  });
});
