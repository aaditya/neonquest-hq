// Replay handler — joins PositionLog + CombatLog over a time window.
//
// Two parallel Prisma queries (not a SQL join) — the two tables have
// different cadences and the consumer (frontend scrubber) wants them
// chronologically interleaved client-side, not stitched server-side. A
// single SQL UNION would have to discriminate row types in the same
// projection which costs us type safety; two separate `findMany` calls
// keep the response shape clean.
//
// Pagination model: per-table `limit`. The default (10k) is enough for
// ~5 minutes of dense play at the current sample rates; the cap (50k)
// is the hard server-side ceiling. The frontend chooses smaller windows
// for finer-grained scrubbing.

import { prisma } from "../db/client.js";
import type { CastEntry, PositionEntry, ReplayQuery, ReplayResponse } from "./types.js";

export async function getReplay(q: ReplayQuery): Promise<ReplayResponse> {
  const playerFilter = q.player ? { equals: q.player } : undefined;

  const [positions, casts] = await Promise.all([
    prisma.positionLog.findMany({
      where: {
        at: { gte: q.from, lt: q.to },
        ...(playerFilter ? { playerAuth: playerFilter } : {}),
      },
      orderBy: { at: "asc" },
      take: q.limit,
    }),
    prisma.combatLog.findMany({
      where: {
        at: { gte: q.from, lt: q.to },
        ...(playerFilter ? { caster: playerFilter } : {}),
      },
      orderBy: { at: "asc" },
      take: q.limit,
    }),
  ]);

  return {
    from: q.from.toISOString(),
    to: q.to.toISOString(),
    player: q.player,
    positions: positions.map(toPositionEntry),
    casts: casts.map(toCastEntry),
  };
}

interface PositionRow {
  at: Date;
  playerAuth: string;
  x: number;
  y: number;
}
function toPositionEntry(p: PositionRow): PositionEntry {
  return { at: p.at.toISOString(), playerAuth: p.playerAuth, x: p.x, y: p.y };
}

interface CastRow {
  at: Date;
  caster: string;
  spellId: string;
  result: string;
  targetName: string | null;
  targetX: number | null;
  targetY: number | null;
  latencyMs: number | null;
}
function toCastEntry(c: CastRow): CastEntry {
  return {
    at: c.at.toISOString(),
    caster: c.caster,
    spellId: c.spellId,
    result: c.result,
    targetName: c.targetName,
    targetX: c.targetX,
    targetY: c.targetY,
    latencyMs: c.latencyMs,
  };
}
