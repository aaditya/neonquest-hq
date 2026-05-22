// Active status state — memory-only, keyed on (playerAuth, statusId).
// Cleared on player disconnect and round end.

import type { ActiveStatus, StatusId } from "./types.js";

const active = new Map<string, Map<StatusId, ActiveStatus>>();

function bucket(player: string): Map<StatusId, ActiveStatus> {
  let m = active.get(player);
  if (!m) {
    m = new Map();
    active.set(player, m);
  }
  return m;
}

export function set(player: string, status: ActiveStatus): void {
  bucket(player).set(status.id, status);
}

export function get(player: string, id: StatusId): ActiveStatus | undefined {
  return active.get(player)?.get(id);
}

export function listFor(player: string): ActiveStatus[] {
  return [...(active.get(player)?.values() ?? [])];
}

export function clear(player: string, id: StatusId): boolean {
  return active.get(player)?.delete(id) ?? false;
}

export function clearAll(player: string): void {
  active.delete(player);
}

/** Iterate every active status, walking by player. Used by the ticker. */
export function* entries(): IterableIterator<[string, ActiveStatus]> {
  for (const [player, statuses] of active) {
    for (const status of statuses.values()) {
      yield [player, status];
    }
  }
}

/** Test-only: drop everything. */
export function reset(): void {
  active.clear();
}
