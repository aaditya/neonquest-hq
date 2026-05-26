// overclock (buff) — CP18c rewrite.
//
// Original mechanic (broken per CP17): per-player CYCLE_SPEED 50.
// 0.2.9_alpha rejects the per-player form, so the boost never landed
// — every brown potion + every adrenaline/second-wind cast was a no-op.
//
// New mechanic: TELEPORT pulse along the player's heading, same pattern
// turbo uses (CP18b). At tickEveryMs=200 the status fires ~5 pulses/sec
// for the duration (default 30s). Each pulse advances BOOST_STEP units
// past the player's organic position. We track a per-player baseline so
// the teleport jump doesn't pollute the next heading computation.

import { sayTo, emit } from "../../../armagetron/commands.js";
import { spell as spellC, info } from "../../../armagetron/colors.js";
import { getPosition } from "../../positions.js";
import type { StatusDef } from "../types.js";

const BOOST_STEP = 6;
const MIN_DELTA = 0.5;

const baselines = new Map<string, { x: number; y: number }>();

export const overclock: StatusDef = {
  id: "overclock",
  category: "buff",
  name: "Overclocked",
  defaultDurationMs: 30_000,
  dispellable: true,
  stacking: "refresh",
  tickEveryMs: 200,

  onApply(player) {
    const pos = getPosition(player);
    if (pos) baselines.set(player, { x: pos.x, y: pos.y });
    sayTo(player, spellC("Overclock! Speed boost active."));
  },

  onTick(player) {
    const cur = getPosition(player);
    if (!cur) return;
    let base = baselines.get(player);
    if (!base) {
      base = { x: cur.x, y: cur.y };
      baselines.set(player, base);
      return;
    }
    const dx = cur.x - base.x;
    const dy = cur.y - base.y;
    const len = Math.hypot(dx, dy);
    if (len < MIN_DELTA) return;
    const nx = dx / len;
    const ny = dy / len;
    const tx = Math.round(cur.x + nx * BOOST_STEP);
    const ty = Math.round(cur.y + ny * BOOST_STEP);
    emit({ kind: "TELEPORT", player, x: tx, y: ty });
    base.x = tx;
    base.y = ty;
  },

  onExpire(player) {
    baselines.delete(player);
    sayTo(player, info("Overclock fades."));
  },
};

/** Test-only. */
export function _resetOverclockState(): void {
  baselines.clear();
}
