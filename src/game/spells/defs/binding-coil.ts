// binding-coil — first cc-applier variant. Single-target root.

import { ccApplier } from "../families/cc-applier.js";

export const bindingCoil = ccApplier({
  id: "binding-coil",
  display: "Root one opponent in place.",
  status: "rooted",
  manaCost: 30,
  cooldownSec: 14,
  targeting: "random-other-on-grid",
  flavor: "{caster} binds {target}!",
});
