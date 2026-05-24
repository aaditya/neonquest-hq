// snare — slow one random opponent (debuff).

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const snare: SpellDef = {
  id: "snare",
  category: "control",
  manaCost: 22,
  cooldownSec: 10,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("slowed"),
    notify("Target slowed."),
  ],
  display: "Slow one opponent.",
};
