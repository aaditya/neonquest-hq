// bulwark — apply warded (defense buff) on self via the buff-self family.

import { buffSelf } from "../families/buff-self.js";

export const bulwark = buffSelf({
  id: "bulwark",
  display: "Apply ward — incoming hostile statuses reduced.",
  category: "defense",
  status: "warded",
  manaCost: 30,
  cooldownSec: 18,
  notifyText: "Warded.",
});
