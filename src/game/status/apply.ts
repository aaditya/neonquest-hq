// Apply / remove entry points used by spell effects (via applyStatus) and
// by lifecycle handlers (clearAll on disconnect).
//
// CP4 v2 behavior:
//   * `stacking: stack` (default) keeps the existing duration and adds the
//     new one on top (capped by `MAX_STACKED_MS` per status to prevent
//     pathological accumulation).
//   * `stacking: refresh` replaces duration with the new value.
//   * `stacking: ignore` no-ops if the status is already active.
//   * Immunity (set via applyImmunity counter primitive) blocks new
//     applications of any status in the immunised category. Expirations
//     and `apply`-issued removes are not affected.

import { log } from "../../log.js";
import { isImmune } from "./immunity.js";
import { getStatusDef, listStatusIds } from "./registry.js";
import { clear, clearAll, get, listFor, set } from "./state.js";
import type { StatusId } from "./types.js";

const MAX_STACKED_MS = 60_000;

export function apply(player: string, id: StatusId, durationMsOverride?: number): void {
  const def = getStatusDef(id);
  if (!def) {
    log.warn("unknown status", { id });
    return;
  }
  if (isImmune(player, def.category)) {
    log.info("status blocked by immunity", { player, status: id, category: def.category });
    return;
  }
  const now = Date.now();
  const duration = durationMsOverride ?? def.defaultDurationMs;
  const existing = get(player, id);

  let appliedAtMs = now;
  let expiresAtMs = now + duration;

  if (existing) {
    if (def.stacking === "ignore") return;
    appliedAtMs = existing.appliedAtMs;
    if (def.stacking === "stack") {
      // Sum the remaining time with the new duration, capped.
      const remaining = Math.max(0, existing.expiresAtMs - now);
      expiresAtMs = now + Math.min(MAX_STACKED_MS, remaining + duration);
    }
    // refresh = expiresAtMs already set to now+duration above.
  }

  set(player, {
    id,
    appliedAtMs,
    expiresAtMs,
    tickCount: 0,
  });
  if (!existing) def.onApply?.(player);
  log.info("status applied", { player, status: id, durationMs: duration, stacking: def.stacking });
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
  const active = listFor(player).map((s) => s.id);
  for (const id of active) {
    const def = getStatusDef(id);
    def?.onExpire?.(player);
  }
  clearAll(player);
}

/**
 * Remove every dispellable status on a player, optionally restricted to a
 * single category. Returns the ids removed.
 */
export function cleanseAll(player: string, categoryFilter?: string): StatusId[] {
  const removed: StatusId[] = [];
  for (const id of listStatusIds()) {
    const def = getStatusDef(id);
    if (!def || !def.dispellable) continue;
    if (categoryFilter && def.category !== categoryFilter) continue;
    if (get(player, id)) {
      remove(player, id);
      removed.push(id);
    }
  }
  return removed;
}
