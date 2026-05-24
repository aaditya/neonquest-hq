// bulwark — apply warded (buff) on self.

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const bulwark: SpellDef = {
  id: "bulwark",
  category: "defense",
  manaCost: 30,
  cooldownSec: 18,
  targeting: "self",
  effects: [
    applyStatus("warded"),
    notify("Warded."),
  ],
  display: "Apply ward — incoming hostile statuses reduced.",
};
