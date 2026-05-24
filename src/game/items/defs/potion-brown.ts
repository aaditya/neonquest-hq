// potion-brown — applies the Overclock status (per CP1 CP5 rebalance the
// brown potion is a movement buff, not a level grant).

import { applyStatus } from "../../spells/effects/index.js";
import type { ItemDef } from "../types.js";

export const potionBrown: ItemDef = {
  id: "potion-brown",
  kind: "consumable",
  name: "brown potion",
  display: "Overclock surge — speed boost for 30 seconds.",
  effects: [applyStatus("overclock", { toCaster: true })],
  dropLevel: 20,
  dropBaseRate: 0.3,
};
