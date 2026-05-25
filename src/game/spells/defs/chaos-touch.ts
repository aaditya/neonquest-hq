// chaos-touch — cheap single-target confuse. Faster cycle than disorient
// at the cost of shorter duration (status defaults apply).

import { ccApplier } from "../families/cc-applier.js";

export const chaosTouch = ccApplier({
  id: "chaos-touch",
  display: "Cheap, fast confuse — short cycle.",
  status: "confused",
  manaCost: 14,
  cooldownSec: 6,
  targeting: "random-other-on-grid",
  flavor: "{caster} touches {target} with chaos.",
});
