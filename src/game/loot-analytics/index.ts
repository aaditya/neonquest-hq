// Loot analytics — refresh + query helpers over the three materialised
// views landed in migration 20260525090000_loot_analytics. The views
// don't exist as Prisma models (Prisma doesn't model materialised views
// natively), so all access is through `$queryRaw` / `$executeRaw`.
//
// Refresh strategy:
//
//   * Periodic refresh on the unified tick loop (default every 10 min).
//   * CONCURRENT refresh — non-blocking, requires the unique indexes
//     present in the migration. Reads stay live while the view is
//     repopulated; the trade-off is the refresh takes ~2× the time of a
//     non-concurrent one. Acceptable here — analytics views are tiny.
//   * On-demand refresh exposed for the replay-api endpoint so a
//     dashboard hit can force a fresh read without waiting for the next
//     tick (only useful in dev / when debugging fresh telemetry).
//
// Env config:
//   LOOT_ANALYTICS_ENABLED      "1" | "0"   default "1"
//   LOOT_ANALYTICS_REFRESH_MS   positive    default 600_000 (10 min)

import { prisma } from "../../db/client.js";
import { register } from "../../runtime/tick.js";
import { log } from "../../log.js";

interface Config {
  enabled: boolean;
  refreshMs: number;
}

const DEFAULTS: Config = {
  enabled: true,
  refreshMs: 10 * 60 * 1000,
};

let config: Config = { ...DEFAULTS };

function loadConfigFromEnv(): void {
  const ms = Number(process.env["LOOT_ANALYTICS_REFRESH_MS"]);
  config = {
    enabled: process.env["LOOT_ANALYTICS_ENABLED"] !== "0",
    refreshMs: Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : DEFAULTS.refreshMs,
  };
}
loadConfigFromEnv();

// ---------------------------------------------------------------------------
// Views — typed query helpers.
// ---------------------------------------------------------------------------

export interface DropRateByLevel {
  player_level: number;
  attempts: number;
  drops: number;
  hit_rate: number;
}

export interface DropsPerItemByLevel {
  def_id: string;
  player_level: number;
  appearances: number;
}

export interface DropsPerAnchor {
  anchor_id: string;
  visits: number;
  pickups: number;
  hit_rate: number;
  avg_player_level: number;
}

export async function getDropRateByLevel(): Promise<DropRateByLevel[]> {
  // BigInt → number conversion: Postgres returns COUNT(*) as bigint;
  // Prisma surfaces it as JS BigInt. JSON.stringify chokes on BigInt,
  // so we coerce at the boundary. Counts will fit in Number for the
  // foreseeable future (Number.MAX_SAFE_INTEGER = 9 quadrillion).
  const rows = await prisma.$queryRaw<Array<DropRateByLevel & { attempts: bigint; drops: bigint }>>`
    SELECT player_level, attempts, drops, hit_rate
      FROM loot_drop_rate_by_level
     ORDER BY player_level
  `;
  return rows.map((r) => ({
    player_level: r.player_level,
    attempts: Number(r.attempts),
    drops: Number(r.drops),
    hit_rate: r.hit_rate,
  }));
}

export async function getDropsPerItemByLevel(): Promise<DropsPerItemByLevel[]> {
  const rows = await prisma.$queryRaw<Array<DropsPerItemByLevel & { appearances: bigint }>>`
    SELECT def_id, player_level, appearances
      FROM loot_drops_per_item_by_level
     ORDER BY def_id, player_level
  `;
  return rows.map((r) => ({
    def_id: r.def_id,
    player_level: r.player_level,
    appearances: Number(r.appearances),
  }));
}

export async function getDropsPerAnchor(): Promise<DropsPerAnchor[]> {
  const rows = await prisma.$queryRaw<Array<DropsPerAnchor & { visits: bigint; pickups: bigint }>>`
    SELECT anchor_id, visits, pickups, hit_rate, avg_player_level
      FROM loot_drops_per_anchor
     ORDER BY visits DESC
  `;
  return rows.map((r) => ({
    anchor_id: r.anchor_id,
    visits: Number(r.visits),
    pickups: Number(r.pickups),
    hit_rate: r.hit_rate,
    avg_player_level: r.avg_player_level,
  }));
}

// ---------------------------------------------------------------------------
// Refresh
// ---------------------------------------------------------------------------

const VIEW_NAMES = [
  "loot_drop_rate_by_level",
  "loot_drops_per_item_by_level",
  "loot_drops_per_anchor",
] as const;

/**
 * Refresh all three views CONCURRENTLY (non-blocking). Each refresh is
 * its own statement so a failure on one view doesn't block the others.
 * Errors are logged and swallowed — the ticker re-fires on the next
 * interval.
 */
export async function refreshAll(): Promise<void> {
  for (const view of VIEW_NAMES) {
    try {
      // CONCURRENTLY requires a unique index (we have one per view).
      // The view name is a literal from a const array, so the $executeRawUnsafe
      // call is safe — it never interpolates user input.
      await prisma.$executeRawUnsafe(`REFRESH MATERIALIZED VIEW CONCURRENTLY "${view}"`);
    } catch (err: unknown) {
      log.error("loot-analytics refresh failed", { view, err: String(err) });
    }
  }
}

export function registerLootAnalyticsRefresh(): void {
  if (!config.enabled) {
    log.info("loot-analytics refresh disabled — skipping registration");
    return;
  }
  register({
    name: "loot-analytics-refresh",
    everyMs: config.refreshMs,
    tick: () => {
      void refreshAll().catch((err: unknown) => {
        log.error("loot-analytics refresh ticker error", { err: String(err) });
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

export function _reset(): void {
  loadConfigFromEnv();
}

export function _setConfig(opts: Partial<Config>): void {
  config = { ...config, ...opts };
}

export function _viewNames(): readonly string[] {
  return VIEW_NAMES;
}
