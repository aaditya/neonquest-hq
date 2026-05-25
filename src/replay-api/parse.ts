// URL query-string → ReplayQuery validation.
//
// Pure function (no IO) so the validation layer is unit-testable in
// isolation. The HTTP server is the only caller; tests drive it through
// the URLSearchParams interface directly.

import type { ReplayQuery } from "./types.js";

export type ParseResult =
  | { ok: true; query: ReplayQuery }
  | { ok: false; reason: string };

const DEFAULT_LIMIT = 10_000;
const MAX_LIMIT = 50_000;

export function parseReplayQuery(params: URLSearchParams): ParseResult {
  const fromStr = params.get("from");
  const toStr = params.get("to");
  if (!fromStr) return { ok: false, reason: "missing 'from' (ISO-8601 timestamp)" };
  if (!toStr) return { ok: false, reason: "missing 'to' (ISO-8601 timestamp)" };

  const from = new Date(fromStr);
  const to = new Date(toStr);
  if (Number.isNaN(from.getTime())) return { ok: false, reason: "invalid 'from' (not a parseable ISO date)" };
  if (Number.isNaN(to.getTime())) return { ok: false, reason: "invalid 'to' (not a parseable ISO date)" };
  if (from >= to) return { ok: false, reason: "'from' must be strictly before 'to'" };

  const player = params.get("player");
  // Disallow empty-string player (would match nothing but is almost always
  // a frontend bug — fail fast).
  if (player !== null && player.length === 0) {
    return { ok: false, reason: "'player' must be non-empty when provided" };
  }

  let limit = DEFAULT_LIMIT;
  const limitStr = params.get("limit");
  if (limitStr !== null) {
    const n = Number(limitStr);
    if (!Number.isFinite(n) || n <= 0) {
      return { ok: false, reason: "invalid 'limit' (must be a positive number)" };
    }
    limit = Math.min(MAX_LIMIT, Math.floor(n));
  }

  return { ok: true, query: { from, to, player, limit } };
}
