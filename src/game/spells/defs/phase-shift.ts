// phase-shift — apply phased buff on self via the buff-self family. The
// phased status's onApply self-immunises against dot/cc/debuff for the
// buff window (see status/effects/phased.ts).

import { buffSelf } from "../families/buff-self.js";

export const phaseShift = buffSelf({
  id: "phase-shift",
  display: "Briefly immune to incoming dot/cc/debuff statuses.",
  category: "phasing",
  status: "phased",
  manaCost: 35,
  cooldownSec: 22,
  notifyText: "Phased — incoming statuses blocked.",
});
