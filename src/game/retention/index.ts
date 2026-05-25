// Retention sweep (CP12). Three telemetry tables grow without bound:
// PositionLog (~35k rows/hour at 16 players), CombatLog (one row per cast),
// LootDrop (one row per anchor pickup attempt). Without a cap, query times
// drift and the Postgres volume swells indefinitely.
//
// Design:
//
//   * Per-table retention windows in days, env-driven (set 0 to disable
//     sweeping that table — empty / hex value is treated as "leave it alone"
//     by skipping the DELETE).
//   * Batched DELETE via $executeRaw with a LIMIT subquery, so a single
//     sweep can't take a long lock or use unbounded memory. Each table
//     iterates up to `maxIterationsPerSweep` × `batchSize` rows per call.
//   * Runs on the unified tick loop at `RETENTION_SWEEP_INTERVAL_MS` (default
//     1 hour). The interval is high because retention only needs to keep
//     pace with ingest, not delete promptly — at 35k rows/hour for
//     PositionLog and a 30-day window, that's 25M-row steady state, and
//     hourly batched cleanup handles it comfortably.
//   * Disabled (`RETENTION_ENABLED=0`) skips registration entirely, so the
//     ticker doesn't fire and the env vars become inert.
//
// Why $executeRaw and not Prisma's `deleteMany`: deleteMany has no LIMIT,
// so on a fresh deploy of a long-running server the first sweep would try
// to delete every row past the cutoff in one transaction. Batched DELETE
// keeps each statement small and predictable.
//
// Why not a Postgres pg_cron job: keeps deployment portable (env vars,
// Docker compose) without DB-side scheduling. Move to pg_cron if we ever
// scale past the single-server topology.

import { prisma } from "../../db/client.js";
import { register } from "../../runtime/tick.js";
import { log } from "../../log.js";

interface Config {
  enabled: boolean;
  positionLogDays: number;
  combatLogDays: number;
  lootDropDays: number;
  sweepIntervalMs: number;
  batchSize: number;
  /** Safety cap: how many batched DELETEs to run per table per sweep. */
  maxIterationsPerSweep: number;
}

const DEFAULTS: Config = {
  enabled: true,
  positionLogDays: 30,
  combatLogDays: 30,
  lootDropDays: 30,
  sweepIntervalMs: 60 * 60 * 1000,
  batchSize: 1000,
  maxIterationsPerSweep: 50,
};

let config: Config = { ...DEFAULTS };

function readIntEnv(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function loadConfigFromEnv(): void {
  config = {
    enabled: process.env["RETENTION_ENABLED"] !== "0",
    positionLogDays: readIntEnv("RETENTION_POSITION_LOG_DAYS", DEFAULTS.positionLogDays),
    combatLogDays: readIntEnv("RETENTION_COMBAT_LOG_DAYS", DEFAULTS.combatLogDays),
    lootDropDays: readIntEnv("RETENTION_LOOT_DROP_DAYS", DEFAULTS.lootDropDays),
    sweepIntervalMs: Math.max(1000, readIntEnv("RETENTION_SWEEP_INTERVAL_MS", DEFAULTS.sweepIntervalMs)),
    batchSize: Math.max(1, readIntEnv("RETENTION_BATCH_SIZE", DEFAULTS.batchSize)),
    maxIterationsPerSweep: Math.max(1, readIntEnv("RETENTION_MAX_ITERATIONS", DEFAULTS.maxIterationsPerSweep)),
  };
}
loadConfigFromEnv();

export interface SweepStats {
  positionLog: number;
  combatLog: number;
  lootDrop: number;
}

const DAY_MS = 86_400_000;

/**
 * Run one full sweep across all three tables. Returns rows deleted per
 * table. Safe to call repeatedly; per-table cutoffs are recomputed each
 * call based on `now`.
 */
export async function sweepOnce(now: Date = new Date()): Promise<SweepStats> {
  const stats: SweepStats = { positionLog: 0, combatLog: 0, lootDrop: 0 };

  if (config.positionLogDays > 0) {
    const cutoff = new Date(now.getTime() - config.positionLogDays * DAY_MS);
    stats.positionLog = await purgeTable("PositionLog", cutoff);
  }
  if (config.combatLogDays > 0) {
    const cutoff = new Date(now.getTime() - config.combatLogDays * DAY_MS);
    stats.combatLog = await purgeTable("CombatLog", cutoff);
  }
  if (config.lootDropDays > 0) {
    const cutoff = new Date(now.getTime() - config.lootDropDays * DAY_MS);
    stats.lootDrop = await purgeTable("LootDrop", cutoff);
  }

  log.info("retention sweep", {
    positionLog: stats.positionLog,
    combatLog: stats.combatLog,
    lootDrop: stats.lootDrop,
    cutoffDays: {
      positionLog: config.positionLogDays,
      combatLog: config.combatLogDays,
      lootDrop: config.lootDropDays,
    },
  });
  return stats;
}

/**
 * Whitelisted tables only. The table name is interpolated into raw SQL, so
 * we never accept arbitrary identifiers — this guard makes that impossible
 * even if a future caller is loose with the input.
 */
type PurgeableTable = "PositionLog" | "CombatLog" | "LootDrop";

async function purgeTable(table: PurgeableTable, cutoff: Date): Promise<number> {
  let total = 0;
  for (let i = 0; i < config.maxIterationsPerSweep; i++) {
    const deleted = await deleteBatch(table, cutoff, config.batchSize);
    total += deleted;
    if (deleted < config.batchSize) break;
  }
  return total;
}

/**
 * One batched DELETE. The subquery LIMIT bounds the lock + transaction size.
 * Returns rows actually deleted.
 */
async function deleteBatch(table: PurgeableTable, cutoff: Date, batchSize: number): Promise<number> {
  // Whitelisted by the type system above; switch keeps the SQL literal next
  // to the table name so audits stay grep-able.
  switch (table) {
    case "PositionLog":
      return Number(await prisma.$executeRaw`
        DELETE FROM "PositionLog"
         WHERE id IN (
           SELECT id FROM "PositionLog" WHERE at < ${cutoff} LIMIT ${batchSize}
         )
      `);
    case "CombatLog":
      return Number(await prisma.$executeRaw`
        DELETE FROM "CombatLog"
         WHERE id IN (
           SELECT id FROM "CombatLog" WHERE at < ${cutoff} LIMIT ${batchSize}
         )
      `);
    case "LootDrop":
      return Number(await prisma.$executeRaw`
        DELETE FROM "LootDrop"
         WHERE id IN (
           SELECT id FROM "LootDrop" WHERE at < ${cutoff} LIMIT ${batchSize}
         )
      `);
  }
}

export function registerRetentionSweeper(): void {
  if (!config.enabled) {
    log.info("retention sweeper disabled — skipping registration");
    return;
  }
  register({
    name: "retention-sweep",
    everyMs: config.sweepIntervalMs,
    tick: () => {
      void sweepOnce().catch((err: unknown) => {
        log.error("retention sweep failed", { err: String(err) });
      });
    },
  });
}

// --------------------------------------------------------------------------
// Test-only helpers.
// --------------------------------------------------------------------------

export function _reset(): void {
  loadConfigFromEnv();
}

export function _setConfig(opts: Partial<Config>): void {
  config = { ...config, ...opts };
}

export function _getConfig(): Readonly<Config> {
  return { ...config };
}
