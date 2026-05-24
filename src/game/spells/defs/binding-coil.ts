// binding-coil — root one random opponent (cc).

import { announce, applyStatus } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const bindingCoil: SpellDef = {
  id: "binding-coil",
  category: "control",
  manaCost: 30,
  cooldownSec: 14,
  targeting: "random-other-on-grid",
  effects: [
    applyStatus("rooted"),
    announce("{caster} binds {target}!"),
  ],
  display: "Root one opponent in place.",
};
