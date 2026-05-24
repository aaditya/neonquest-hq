// antidote — purify every dispellable dot on self.

import { notify, purify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const antidote: SpellDef = {
  id: "antidote",
  category: "utility",
  manaCost: 20,
  cooldownSec: 12,
  targeting: "self",
  effects: [
    purify("dot"),
    notify("Cleansed all dots."),
  ],
  display: "Remove every damage-over-time status from yourself.",
};
