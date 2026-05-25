// snare — first slowed cc-applier variant. Single-target, cheap.

import { ccApplier } from "../families/cc-applier.js";

export const snare = ccApplier({
  id: "snare",
  display: "Slow one opponent.",
  status: "slowed",
  manaCost: 22,
  cooldownSec: 10,
  targeting: "random-other-on-grid",
  flavor: "{caster} snares {target}.",
});
