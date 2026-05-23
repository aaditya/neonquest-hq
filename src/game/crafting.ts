// MVP recipe matcher — operates on ItemDef ids.
//
// A recipe lists input defIds (one consumed item per slot) and an output
// defId. On execution: find one owned item per input slot, destroy each
// with a CRAFT transfer, then create the output Item. Whole flow lives in
// one Prisma transaction so a partial craft never leaves a player short.

import { prisma } from "../db/client.js";
import { signTransfer } from "../db/signing.js";
import { sayTo } from "../armagetron/commands.js";
import { ok as okC, err } from "../armagetron/colors.js";

interface Recipe {
  inputs: string[];          // defIds (one item per slot)
  output: string;            // defId
  describe: string;
}

export const RECIPES: Record<string, Recipe> = {
  // Key is normalized ingredient list (sorted, joined by "+").
  "potion-red+potion-red": {
    inputs: ["potion-red", "potion-red"],
    output: "potion-brown",
    describe: "2 red potions -> 1 brown potion",
  },
};

const TOKEN_TO_DEF: Record<string, string> = {
  red: "potion-red",
  brown: "potion-brown",
};

export function normalizeIngredients(tokens: string[]): string {
  return tokens
    .map((t) => TOKEN_TO_DEF[t.toLowerCase()] ?? t.toLowerCase())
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
    sayTo(name, err(`No recipe matches: ${ingredientTokens.join(" + ")}`));
    return;
  }

  const success = await prisma.$transaction(async (tx) => {
    // Reserve one item per input slot. Same defId can appear multiple
    // times → we must avoid double-counting one item across two slots.
    const reservedIds = new Set<string>();
    for (const defId of recipe.inputs) {
      const item = await tx.item.findFirst({
        where: {
          ownerAuth: name,
          defId,
          id: { notIn: [...reservedIds] },
        },
        orderBy: { createdAt: "asc" },
      });
      if (!item) return false;
      reservedIds.add(item.id);
    }

    // Destroy each reserved item (signed transfer).
    const now = new Date();
    for (const itemId of reservedIds) {
      await tx.item.update({
        where: { id: itemId },
        data: { ownerAuth: null },
      });
      await tx.itemTransfer.create({
        data: {
          itemId,
          fromAuth: name,
          toAuth: null,
          reason: "CRAFT",
          at: now,
          signature: signTransfer({
            itemId, fromAuth: name, toAuth: null, reason: "CRAFT", at: now,
          }),
        },
      });
    }

    // Create the output item.
    const out = await tx.item.create({
      data: { defId: recipe.output, ownerAuth: name },
    });
    await tx.itemTransfer.create({
      data: {
        itemId: out.id,
        fromAuth: null,
        toAuth: name,
        reason: "CRAFT",
        at: out.createdAt,
        signature: signTransfer({
          itemId: out.id, fromAuth: null, toAuth: name, reason: "CRAFT", at: out.createdAt,
        }),
      },
    });
    return true;
  });

  if (!success) {
    sayTo(name, err(`Not enough ingredients for: ${recipe.describe}`));
    return;
  }
  sayTo(name, okC(`Crafted: ${recipe.describe}`));
}
