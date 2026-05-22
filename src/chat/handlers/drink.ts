// /drink <potion> — consume one potion of the named kind.
//
// Brown potion was originally a "gain a level" effect, which the movement-
// first philosophy explicitly bans (vertical stat inflation). Phase 1 CP5
// re-purposes it as an Overclock buff — same crafting recipe, but the reward
// is a 30s movement-affecting status rather than a permanent stat bump.

import type { ItemKind } from "@prisma/client";
import { sayTo } from "../../armagetron/commands.js";
import { prisma } from "../../db/client.js";
import { getPlayer, removeItem, setMana } from "../../db/repo.js";
import { err, ok, loot } from "../../armagetron/colors.js";
import { apply as applyStatus } from "../../game/status/apply.js";

function kindFor(token: string): ItemKind | null {
  const t = token.toLowerCase();
  if (t === "red") return "POTION_RED";
  if (t === "brown") return "POTION_BROWN";
  return null;
}

export async function handleDrink(name: string, args: string[]): Promise<void> {
  const token = args[0];
  if (!token) {
    sayTo(name, err("Usage: /drink <red|brown>"));
    return;
  }
  const kind = kindFor(token);
  if (!kind) {
    sayTo(name, err(`Unknown potion: ${token}`));
    return;
  }

  const consumed = await prisma.$transaction((tx) => removeItem(tx, name, kind, 1));
  if (!consumed) {
    sayTo(name, err(`No ${token} potion to drink.`));
    return;
  }

  const p = await getPlayer(name);
  if (!p) return;

  if (kind === "POTION_RED") {
    const restored = Math.min(p.manaMax, p.mana + Math.floor(p.manaMax / 2));
    await setMana(name, restored);
    sayTo(name, ok(`Mana restored to ${restored}/${p.manaMax}.`));
    return;
  }
  // Brown: applies Overclock (30s speed boost). The status engine handles
  // the engine-level effect and the on-expire announcement.
  applyStatus(name, "overclock");
  sayTo(name, loot("Brown potion: overclock surge!"));
}
