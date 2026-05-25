// blur — very brief phased buff on self. Cheaper than phase-shift but the
// window is small — a get-out-of-jail spell for a single incoming threat.

import { buffSelf } from "../families/buff-self.js";

export const blur = buffSelf({
  id: "blur",
  display: "Briefest phase — 1.5 seconds of status immunity.",
  category: "phasing",
  status: "phased",
  manaCost: 20,
  cooldownSec: 12,
  durationMs: 1_500,
  notifyText: "Blurred.",
});
