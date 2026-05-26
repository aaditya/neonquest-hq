// slowed (debuff) — CP18c rewrite.
//
// Original mechanic (broken per CP17): per-player CYCLE_SPEED 18.
// Engine rejected it. Slowed has been a chat-only effect since launch.
//
// New mechanic: TELEPORT pulse BACKWARDS along the player's heading. On
// each pulse we measure organic forward progress since the last baseline
// and yank them back SLOW_STEP units. Net effect: each tick the player
// loses some of their organic motion to a backwards teleport. At
// SLOW_STEP=4 and tickEveryMs=200, a player moving at ~30 u/s loses
// ~20 u/s to the pullback — roughly a 65% effective slow.
//
// Stationary players don't pulse (no organic delta to react to).

import { sayTo, emit } from "../../../armagetron/commands.js";
import { warn, info } from "../../../armagetron/colors.js";
import { getPosition } from "../../positions.js";
import type { StatusDef } from "../types.js";

const SLOW_STEP = 4;
const MIN_DELTA = 0.5;

const baselines = new Map<string, { x: number; y: number }>();

export const slowed: StatusDef = {
  id: "slowed",
  category: "debuff",
  name: "Slowed",
  defaultDurationMs: 6_000,
  dispellable: true,
  stacking: "refresh",
  tickEveryMs: 200,

  onApply(player) {
    const pos = getPosition(player);
    if (pos) baselines.set(player, { x: pos.x, y: pos.y });
    sayTo(player, warn("Slowed — your cycle drags."));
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
    // Pull BACKWARD: subtract step along heading instead of adding.
    const tx = Math.round(cur.x - nx * SLOW_STEP);
    const ty = Math.round(cur.y - ny * SLOW_STEP);
    emit({ kind: "TELEPORT", player, x: tx, y: ty });
    base.x = tx;
    base.y = ty;
  },

  onExpire(player) {
    baselines.delete(player);
    sayTo(player, info("Slow fades."));
  },
};

/** Test-only. */
export function _resetSlowedState(): void {
  baselines.clear();
}
