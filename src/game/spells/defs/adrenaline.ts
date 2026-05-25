// adrenaline — mid-duration overclock buff on self. Costlier than dash,
// longer-lived; lives in the buff category (vs. dash's mobility) because
// the design intent is sustained pressure, not a movement burst.

import { buffSelf } from "../families/buff-self.js";

export const adrenaline = buffSelf({
  id: "adrenaline",
  display: "Sustained overclock — 8 seconds.",
  category: "buff",
  status: "overclock",
  manaCost: 28,
  cooldownSec: 16,
  durationMs: 8_000,
  notifyText: "Adrenaline pumping.",
});
