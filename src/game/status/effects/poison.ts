// poison (dot) — CP18d rewrite.
//
// Original mechanic (broken per CP17): per-player CYCLE_RUBBER drain.
// Every poison/bleed tick has been a silent no-op since launch.
//
// New mechanic: trailing death zones. Each tick we sample the player's
// current position, compute their heading from the last seen position,
// and spawn a small short-lived death zone slightly BEHIND them along
// that heading. A moving player leaves a hazardous trail; touching their
// own trail (or being pushed into it by an opponent) costs them rubber
// through honest engine collision instead of a fake stat change.
//
// Stationary players: skipped. "Sitting still cures poison" is acceptable
// because cycles don't really sit still in Armagetron (light cycles are
// always moving on the grid).

import { sayTo, spawnDeathZone } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import { getPosition } from "../../positions.js";
import type { StatusDef } from "../types.js";

const MIN_DELTA = 0.5;
const TRAIL_OFFSET = 5;
const ZONE_RADIUS = 3;
// Shrink matches tickEveryMs (1s) so the trail zone fades just as the next
// pulse spawns; the player isn't navigating a thicket of stacked zones.
const ZONE_GROWTH = -3;

const lastSeen = new Map<string, { x: number; y: number }>();

export const poison: StatusDef = {
  id: "poison",
  category: "dot",
  name: "Poisoned",
  defaultDurationMs: 8_000,
  dispellable: true,
  stacking: "stack",
  tickEveryMs: 1000,

  onApply(player) {
    const pos = getPosition(player);
    if (pos) lastSeen.set(player, { x: pos.x, y: pos.y });
    sayTo(player, err("You are poisoned — your trail turns deadly."));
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
      // Stationary — skip the pulse but refresh the baseline so the next
      // tick measures from here, not from a stale historical position.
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
    sayTo(player, warn("Poison wears off."));
  },
};

/** Test-only. */
export function _resetPoisonState(): void {
  lastSeen.clear();
}
