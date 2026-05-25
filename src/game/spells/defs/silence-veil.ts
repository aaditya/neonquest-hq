// silence-veil — AoE silence. Catches a cluster of opponents around a
// focal target. Level-gated heavy version of hush.

import { ccApplier } from "../families/cc-applier.js";

export const silenceVeil = ccApplier({
  id: "silence-veil",
  display: "AoE silence — denies a cluster of opponents.",
  status: "silenced",
  manaCost: 55,
  cooldownSec: 25,
  targeting: "aoe-at-target",
  flavor: "{caster} draws a veil of silence around {target}!",
  levelGate: 25,
});
