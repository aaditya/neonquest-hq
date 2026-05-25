// Wire format for the replay read API (CP14). Pinned here so a future
// frontend can depend on a stable shape without recompiling the server.
//
// All timestamps are ISO-8601 strings in UTC. Coordinates are the raw
// Armagetron-grid floats (no scaling). result is the Prisma CastResult
// enum value as a string (OK / REJECTED / NO_TARGET / ERROR / INTERRUPTED
// / REFLECTED) — kept as string instead of a TS union to avoid coupling
// the API consumer to our generated Prisma types.

export interface ReplayResponse {
  from: string;
  to: string;
  player: string | null;
  positions: PositionEntry[];
  casts: CastEntry[];
}

export interface PositionEntry {
  at: string;
  playerAuth: string;
  x: number;
  y: number;
}

export interface CastEntry {
  at: string;
  caster: string;
  spellId: string;
  result: string;
  targetName: string | null;
  targetX: number | null;
  targetY: number | null;
  latencyMs: number | null;
}

export interface ReplayQuery {
  from: Date;
  to: Date;
  /** Optional case-sensitive exact match. When set, both PositionLog.playerAuth
   *  and CombatLog.caster are filtered to this name. */
  player: string | null;
  /** Per-table cap on rows returned. Bounded so a misclicked frontend
   *  can't pull a million rows. */
  limit: number;
}
