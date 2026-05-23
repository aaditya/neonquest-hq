// rooted (cc) — emergency brake nail. Engine has no immobilise primitive,
// so the closest behaviour is "very high brake deceleration": holding any
// turn becomes punishing because the cycle decelerates the moment its
// velocity component drops. Per-player CYCLE_BRAKE 200 leans into that.
//
// Also blocks casting while rooted, so the player can't simply burn out
// their immobility with a defensive cast.

import { emit, sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import type { StatusDef } from "../types.js";

const ROOT_BRAKE = 200;
const BASELINE_BRAKE = 30;

export const rooted: StatusDef = {
  id: "rooted",
  category: "cc",
  name: "Rooted",
  defaultDurationMs: 3_000,
  dispellable: true,
  stacking: "refresh",
  gates: { cantCast: true },

  onApply(player) {
    emit({ kind: "CYCLE_BRAKE_PLAYER", player, value: ROOT_BRAKE });
    sayTo(player, err("Rooted — your cycle resists movement."));
  },
  onExpire(player) {
    emit({ kind: "CYCLE_BRAKE_PLAYER", player, value: BASELINE_BRAKE });
    sayTo(player, warn("Roots release."));
  },
};
