// hush — single-target silence. The control-category variant of CP7's
// `mind-spike` (which uses category "debuff" historically).

import { ccApplier } from "../families/cc-applier.js";

export const hush = ccApplier({
  id: "hush",
  display: "Silence one opponent — they can't cast.",
  status: "silenced",
  manaCost: 28,
  cooldownSec: 12,
  targeting: "random-other-on-grid",
  flavor: "{caster} hushes {target}.",
});
