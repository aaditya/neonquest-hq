// bleed (dot) — CP18d rewrite.
//
// Same trail-of-death pattern as poison, tuned for higher pressure:
//   * tickEveryMs 500 (vs poison's 1000) → twice the trail density
//   * Larger trail zone (radius 4 vs 3) → wider hazard footprint
//   * Tighter offset behind the player → easier to back into
// Shorter total duration (4s vs 8s) keeps the per-cast damage budget
// comparable; bleed is the burst dot, poison is the sustained one.

import { sayTo, spawnDeathZone } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import { getPosition } from "../../positions.js";
import type { StatusDef } from "../types.js";

const MIN_DELTA = 0.5;
const TRAIL_OFFSET = 3;
const ZONE_RADIUS = 4;
// Shrink matches tickEveryMs (500ms) so zones don't pile up.
const ZONE_GROWTH = -8;

const lastSeen = new Map<string, { x: number; y: number }>();

export const bleed: StatusDef = {
  id: "bleed",
  category: "dot",
  name: "Bleeding",
  defaultDurationMs: 4_000,
  dispellable: true,
  stacking: "stack",
  tickEveryMs: 500,

  onApply(player) {
    const pos = getPosition(player);
    if (pos) lastSeen.set(player, { x: pos.x, y: pos.y });
    sayTo(player, err("Bleeding! Your trail bleeds red."));
  },

  onTick(player) {
    const cur = getPosition(player);
    if (!cur) return;
    let prev = lastSeen.get(player);
    if (!prev) {
      prev = { x: cur.x, y: cur.y };
      lastSeen.set(player, prev);
      return;
    }
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < MIN_DELTA) {
      prev.x = cur.x;
      prev.y = cur.y;
      return;
    }
    const nx = dx / len;
    const ny = dy / len;
    const zx = Math.round(cur.x - nx * TRAIL_OFFSET);
    const zy = Math.round(cur.y - ny * TRAIL_OFFSET);
    spawnDeathZone(zx, zy, ZONE_RADIUS, { growth: ZONE_GROWTH });
    prev.x = cur.x;
    prev.y = cur.y;
  },

  onExpire(player) {
    lastSeen.delete(player);
    sayTo(player, warn("Bleeding stops."));
  },
};

/** Test-only. */
export function _resetBleedState(): void {
  lastSeen.clear();
}
