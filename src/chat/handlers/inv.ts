// /inv — list items owned by the caller, grouped by def. Unknown def ids
// (orphaned items from removed defs) get a fallback label so they don't
// silently disappear.

import { sayTo } from "../../armagetron/commands.js";
import { info, loot } from "../../armagetron/colors.js";
import { getOwnedItems } from "../../db/repo.js";
import { getItemDef } from "../../game/items/registry.js";

export async function handleInv(name: string): Promise<void> {
  const items = await getOwnedItems(name);
  if (items.length === 0) {
    sayTo(name, info("Inventory: (empty)"));
    return;
  }
  const byDef = new Map<string, number>();
  for (const i of items) byDef.set(i.defId, (byDef.get(i.defId) ?? 0) + 1);

  const parts: string[] = [];
  for (const [defId, qty] of byDef) {
    const def = getItemDef(defId);
    const label = def?.name ?? defId;
    parts.push(loot(qty > 1 ? `${label} x${qty}` : label));
  }
  sayTo(name, `${info("Inventory:")} ${parts.join(", ")}`);
}
