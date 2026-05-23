// Per-player, per-category status immunities.
//
// `applyImmunity(category, ms)` writes an entry here; `apply()` in apply.ts
// consults `isImmune()` before adding a new status. Expiry is lazy — old
// entries are dropped when checked.

import type { StatusCategory } from "./categories.js";

const entries = new Map<string, Map<StatusCategory, number>>();

export function setImmune(player: string, category: StatusCategory, durationMs: number): void {
  let m = entries.get(player);
  if (!m) {
    m = new Map();
    entries.set(player, m);
  }
  const newExpiry = Date.now() + durationMs;
  const existing = m.get(category) ?? 0;
  // Extend, never shorten.
  if (newExpiry > existing) m.set(category, newExpiry);
}

export function isImmune(player: string, category: StatusCategory): boolean {
  const m = entries.get(player);
  if (!m) return false;
  const expiresAt = m.get(category);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    m.delete(category);
    return false;
  }
  return true;
}

export function clearAll(player: string): void {
  entries.delete(player);
}

/** Test-only. */
export function reset(): void {
  entries.clear();
}
