// mind-spike — silence one random opponent, blocking their casts.

import { announce, applyStatus } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const mindSpike: SpellDef = {
  id: "mind-spike",
  category: "debuff",
  manaCost: 30,
  cooldownSec: 15,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("silenced"),
    announce("{caster} silences {target}!"),
  ],
  display: "Silence one opponent — they can't cast for the duration.",
};
