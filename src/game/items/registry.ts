// Static registry of ItemDefs. Adding a new item is one def file + one
// import here — no Prisma migration required (Item.defId is plain text).

import { potionBrown } from "./defs/potion-brown.js";
import { potionRed } from "./defs/potion-red.js";
import type { ItemDef } from "./types.js";

const ALL: ItemDef[] = [potionRed, potionBrown];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  ALL.map((d) => [d.id, d]),
);

export function getItemDef(id: string): ItemDef | undefined {
  return ITEMS[id];
}

export function listItems(): ItemDef[] {
  return [...ALL];
}
