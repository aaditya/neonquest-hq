import { modifySpeed, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export const turbo: SpellDef = {
  id: "turbo",
  category: "buff",
  manaCost: 20,
  cooldownSec: 12,
  targeting: "self",
  effects: [
    modifySpeed(50),
    notify("Turbo! Speed boost until end of round."),
  ],
  display: "Speed boost until round end.",
};
