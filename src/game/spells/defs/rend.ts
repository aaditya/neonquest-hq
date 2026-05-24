// rend — applies bleed (dot) to one random opponent. Cheap, short cooldown.

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const rend: SpellDef = {
  id: "rend",
  category: "attack-targeted",
  manaCost: 18,
  cooldownSec: 8,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("bleed"),
    notify("Bleeding."),
  ],
  display: "Apply bleed to one opponent.",
};
