// Apply / remove entry points used by spell effects (via applyStatus) and
// by lifecycle handlers (clearAll on disconnect).

import { log } from "../../log.js";
import { getStatusDef } from "./registry.js";
import { clear, clearAll, get, set } from "./state.js";
import type { StatusId } from "./types.js";

export function apply(player: string, id: StatusId, durationMsOverride?: number): void {
  const def = getStatusDef(id);
  if (!def) {
    log.warn("unknown status", { id });
    return;
  }
  const now = Date.now();
  const duration = durationMsOverride ?? def.defaultDurationMs;
  const existing = get(player, id);
  // Re-application refreshes duration; tickCount restarts so cadence is
  // predictable (a re-applied poison ticks again after its interval, not
  // immediately).
  set(player, {
    id,
    appliedAtMs: existing?.appliedAtMs ?? now,
    expiresAtMs: now + duration,
    tickCount: 0,
  });
  if (!existing) def.onApply?.(player);
  log.info("status applied", { player, status: id, durationMs: duration });
}

export function remove(player: string, id: StatusId): void {
  const def = getStatusDef(id);
  if (!def) return;
  if (clear(player, id)) {
    def.onExpire?.(player);
    log.info("status removed", { player, status: id });
  }
}

/** Wipe every status on a player. Called on PLAYER_LEFT and DEATH_*. */
export function removeAll(player: string): void {
  const tags = [...(getActiveIds(player))];
  for (const id of tags) {
    const def = getStatusDef(id);
    def?.onExpire?.(player);
  }
  clearAll(player);
}

function* getActiveIds(player: string): IterableIterator<StatusId> {
  const def = get(player, "poison");
  if (def) yield "poison";
  // Hard-coded list keeps the state module dependency-free. If statuses grow
  // unwieldy we'll move to a richer state API.
  for (const id of [
    "frost", "overclock", "entropy", "slipstream", "fracture",
    "silenced", "confused", "weakened",
  ] as StatusId[]) {
    if (get(player, id)) yield id;
  }
}
