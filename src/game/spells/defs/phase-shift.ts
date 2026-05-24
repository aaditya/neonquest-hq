// phase-shift — apply phased buff on self. Self-immunises against dot/cc/
// debuff for the buff window (see status/effects/phased.ts onApply).

import { applyStatus, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const phaseShift: SpellDef = {
  id: "phase-shift",
  category: "phasing",
  manaCost: 35,
  cooldownSec: 22,
  targeting: "self",
  effects: [
    applyStatus("phased"),
    notify("Phased — incoming statuses blocked."),
  ],
  display: "Briefly immune to incoming dot/cc/debuff statuses.",
};
