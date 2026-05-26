// rooted (cc) — CP18c rewrite.
//
// Original mechanic (broken per CP17): per-player CYCLE_BRAKE 200 to make
// movement self-decelerating. Engine rejects the per-player form, so for
// every cast since launch the brake stayed at the freestyle baseline and
// the player wasn't slowed at all (only the `cantCast` gate landed).
//
// New mechanic: snap-back to anchor. On apply we capture the player's
// current position as the root anchor. Each tick we TELEPORT them back
// to it. Tick cadence is 50ms — three times the engine's natural
// PLAYER_GRIDPOS rate — so any organic motion is reversed inside one
// frame and the player visually sticks to the anchor. They can still
// turn their cycle, but the cycle won't go anywhere.
//
// `cantCast` gate is preserved — being rooted shouldn't be escapable via
// a defensive cast.

import { sayTo, emit } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import { getPosition } from "../../positions.js";
import type { StatusDef } from "../types.js";

const anchors = new Map<string, { x: number; y: number }>();

export const rooted: StatusDef = {
  id: "rooted",
  category: "cc",
  name: "Rooted",
  defaultDurationMs: 3_000,
  dispellable: true,
  stacking: "refresh",
  gates: { cantCast: true },
  tickEveryMs: 50,

  onApply(player) {
    const pos = getPosition(player);
    if (pos) anchors.set(player, { x: Math.round(pos.x), y: Math.round(pos.y) });
    sayTo(player, err("Rooted — your cycle resists movement."));
  },

  onTick(player) {
    const anchor = anchors.get(player);
    if (!anchor) return;
    const cur = getPosition(player);
    if (!cur) return;
    if (Math.round(cur.x) === anchor.x && Math.round(cur.y) === anchor.y) return;
    emit({ kind: "TELEPORT", player, x: anchor.x, y: anchor.y });
  },

  onExpire(player) {
    anchors.delete(player);
    sayTo(player, warn("Roots release."));
  },
};

/** Test-only. */
export function _resetRootedState(): void {
  anchors.clear();
}
