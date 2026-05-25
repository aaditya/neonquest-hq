// disorient — single-target confuse. Makes the target's random-other-
// targeting re-roll at cast resolve (see status/effects/confused.ts).

import { ccApplier } from "../families/cc-applier.js";

export const disorient = ccApplier({
  id: "disorient",
  display: "Confuse one opponent — their targeted casts re-roll.",
  status: "confused",
  manaCost: 24,
  cooldownSec: 11,
  targeting: "random-other-on-grid",
  flavor: "{caster} disorients {target}.",
});
