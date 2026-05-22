import { describe, expect, it } from "vitest";
import { RECIPES, normalizeIngredients } from "../src/game/crafting.js";

describe("crafting recipe matcher", () => {
  it("normalizes ingredient tokens to canonical sorted form", () => {
    expect(normalizeIngredients(["red", "red"])).toBe("POTION_RED+POTION_RED");
    expect(normalizeIngredients(["RED", "red"])).toBe("POTION_RED+POTION_RED");
  });

  it("matches the red + red -> brown recipe", () => {
    const key = normalizeIngredients(["red", "red"]);
    expect(RECIPES[key]).toBeDefined();
    expect(RECIPES[key]?.output).toEqual({ kind: "POTION_BROWN", qty: 1 });
  });

  it("does not match a single red potion", () => {
    expect(RECIPES[normalizeIngredients(["red"])]).toBeUndefined();
  });

  it("does not match red + brown", () => {
    expect(RECIPES[normalizeIngredients(["red", "brown"])]).toBeUndefined();
  });
});
