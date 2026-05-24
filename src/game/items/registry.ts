// Static registry of ItemDefs. Adding a new item is one def file + one
// import here — no Prisma migration required (Item.defId is plain text).

import { potionBrown } from "./defs/potion-brown.js";
import { potionRainbow } from "./defs/potion-rainbow.js";
import { potionRed } from "./defs/potion-red.js";
import type { ItemDef } from "./types.js";

// Order matters for the loot drop-table: items are rolled independently
// in this order, first hit wins. Rarer / more exciting items come first
// so they win on overlap with common items.
const ALL: ItemDef[] = [potionRainbow, potionRed, potionBrown];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  ALL.map((d) => [d.id, d]),
);

export function getItemDef(id: string): ItemDef | undefined {
  return ITEMS[id];
}

export function listItems(): ItemDef[] {
  return [...ALL];
}
