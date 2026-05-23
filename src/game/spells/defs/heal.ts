import { modifyRubber, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const heal: SpellDef = {
  id: "heal",
  category: "healing",
  manaCost: 35,
  cooldownSec: 20,
  targeting: "self",
  effects: [
    modifyRubber(20),
    notify("Rubber restored."),
  ],
  display: "Top up rubber.",
};
