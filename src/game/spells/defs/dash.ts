// dash — short overclock buff on self. Cheaper, briefer, lower-cooldown
// alternative to /turbo's persistent brake flip.

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const dash: SpellDef = {
  id: "dash",
  category: "mobility",
  manaCost: 15,
  cooldownSec: 8,
  targeting: "self",
  effects: [
    applyStatus("overclock", { durationMs: 4_000 }),
    notify("Dash!"),
  ],
  display: "Short overclock surge — 4 seconds.",
};
