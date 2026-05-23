import { describe, expect, it } from "vitest";
import { RECIPES, normalizeIngredients } from "../src/game/crafting.js";

describe("crafting recipe matcher", () => {
  it("normalizes ingredient tokens to canonical sorted defIds", () => {
    expect(normalizeIngredients(["red", "red"])).toBe("potion-red+potion-red");
    expect(normalizeIngredients(["RED", "red"])).toBe("potion-red+potion-red");
  });

  it("matches the red + red -> brown recipe (defId output)", () => {
    const key = normalizeIngredients(["red", "red"]);
    expect(RECIPES[key]).toBeDefined();
    expect(RECIPES[key]?.output).toBe("potion-brown");
    expect(RECIPES[key]?.inputs).toEqual(["potion-red", "potion-red"]);
  });

  it("does not match a single red potion", () => {
    expect(RECIPES[normalizeIngredients(["red"])]).toBeUndefined();
  });

  it("does not match red + brown", () => {
    expect(RECIPES[normalizeIngredients(["red", "brown"])]).toBeUndefined();
  });
});
