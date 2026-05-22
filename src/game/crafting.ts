// MVP: one recipe — 2 red potions -> 1 brown potion.
// Realized as a single Prisma transaction (the canonical example of why we
// chose SQL over Mongo).

import type { ItemKind } from "@prisma/client";
import { prisma } from "../db/client.js";
import { removeItem } from "../db/repo.js";
import { sayTo } from "../armagetron/commands.js";

interface Recipe {
  inputs: { kind: ItemKind; qty: number }[];
  output: { kind: ItemKind; qty: number };
  describe: string;
}

export const RECIPES: Record<string, Recipe> = {
  // Key is normalized ingredient list (sorted, joined by "+")
  "POTION_RED+POTION_RED": {
    inputs: [{ kind: "POTION_RED", qty: 2 }],
    output: { kind: "POTION_BROWN", qty: 1 },
    describe: "2 red potions -> 1 brown potion",
  },
};

export function normalizeIngredients(tokens: string[]): string {
  return tokens
    .map((t) => `POTION_${t.toUpperCase()}`)
    .sort()
    .join("+");
}

export async function craft(name: string, ingredientTokens: string[]): Promise<void> {
  if (ingredientTokens.length === 0) {
    sayTo(name, "Usage: /craft <item> <item> [...]   (try `/craft red red`)");
    return;
  }
  const key = normalizeIngredients(ingredientTokens);
  const recipe = RECIPES[key];
  if (!recipe) {
    sayTo(name, `No recipe matches: ${ingredientTokens.join(" + ")}`);
    return;
  }

  const ok = await prisma.$transaction(async (tx) => {
    for (const input of recipe.inputs) {
      const taken = await removeItem(tx, name, input.kind, input.qty);
      if (!taken) return false;
    }
    await tx.inventoryItem.upsert({
      where: { playerAuth_kind: { playerAuth: name, kind: recipe.output.kind } },
      create: { playerAuth: name, kind: recipe.output.kind, qty: recipe.output.qty },
      update: { qty: { increment: recipe.output.qty } },
    });
    return true;
  });

  if (!ok) {
    sayTo(name, `Not enough ingredients for: ${recipe.describe}`);
    return;
  }
  sayTo(name, `Crafted: ${recipe.describe}`);
}
