// hex-of-decay — applies poison (dot) to one random opponent.

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const hexOfDecay: SpellDef = {
  id: "hex-of-decay",
  category: "debuff",
  manaCost: 22,
  cooldownSec: 10,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("poison"),
    notify("Poison applied."),
  ],
  display: "Apply poison to one opponent.",
};
