// minefield — large slow-shrinking static zone. First static-zone family
// variant. Great for area denial near rally points.

import { staticZone } from "../families/static-zone.js";

export const minefield = staticZone({
  id: "minefield",
  display: "Drop a large, slow-shrinking death zone at your position.",
  manaCost: 50,
  cooldownSec: 25,
  radius: 20,
  growth: -0.1,
  notifyText: "Minefield laid.",
});
