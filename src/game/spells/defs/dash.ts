// dash — short overclock surge on self. Mobility-category variant of the
// buff-self family (a brief, cheap movement burst).

import { buffSelf } from "../families/buff-self.js";

export const dash = buffSelf({
  id: "dash",
  display: "Short overclock surge — 4 seconds.",
  category: "mobility",
  status: "overclock",
  manaCost: 15,
  cooldownSec: 8,
  durationMs: 4_000,
  notifyText: "Dash!",
});
