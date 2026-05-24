// /drink <potion> — consume one potion of the named kind.
//
// Resolves the token ("red" / "brown") to a defId, finds the oldest owned
// item with that defId, and runs it through useItem(). The item def owns
// the effect; this handler is just routing.

import { sayTo } from "../../armagetron/commands.js";
import { findOwnedByDef } from "../../db/repo.js";
import { useItem } from "../../game/items/use.js";
import { err } from "../../armagetron/colors.js";

function defIdFor(token: string): string | null {
  const t = token.toLowerCase();
  if (t === "red") return "potion-red";
  if (t === "brown") return "potion-brown";
  if (t === "rainbow") return "potion-rainbow";
  return null;
}

export async function handleDrink(name: string, args: string[]): Promise<void> {
  const token = args[0];
  if (!token) {
    sayTo(name, err("Usage: /drink <red|brown|rainbow>"));
    return;
  }
  const defId = defIdFor(token);
  if (!defId) {
    sayTo(name, err(`Unknown potion: ${token}`));
    return;
  }
  const item = await findOwnedByDef(name, defId);
  if (!item) {
    sayTo(name, err(`No ${token} potion to drink.`));
    return;
  }
  await useItem(name, item.id);
}
