import { sayTo } from "../../armagetron/commands.js";
import { info, loot } from "../../armagetron/colors.js";
import { getOrCreatePlayer } from "../../db/repo.js";
import { describeKind } from "../../game/inventory.js";

export async function handleInv(name: string): Promise<void> {
  const p = await getOrCreatePlayer(name);
  const owned = p.inventory.filter((i) => i.qty > 0);
  if (owned.length === 0) {
    sayTo(name, info("Inventory: (empty)"));
    return;
  }
  const parts = owned.map((i) => loot(`${describeKind(i.kind)} x${i.qty}`));
  sayTo(name, `${info("Inventory:")} ${parts.join(", ")}`);
}
