// Loot analytics tests. Mocks $queryRaw / $executeRawUnsafe so we never
// touch the real DB. Asserts:
//
//   * BigInt → number coercion on count columns (Postgres COUNT(*) is
//     bigint; we need plain JS numbers in the JSON response).
//   * SQL targets the correct view name for each query.
//   * refreshAll issues exactly one statement per view, CONCURRENTLY,
//     in the canonical order.
//   * One view's refresh failure does not skip the next.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryCalls, execCalls, queryQueue, queryRejectQueue, execRejectIndexes, prismaMock } =
  vi.hoisted(() => {
    interface QueryCall {
      sql: string;
      values: unknown[];
    }
    const queryCalls: QueryCall[] = [];
    const execCalls: Array<{ sql: string; values: unknown[] }> = [];
    const queryQueue: unknown[][] = [];
    const queryRejectQueue: Array<Error | null> = [];
    const execRejectIndexes = new Set<number>();
    const prismaMock = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
        queryCalls.push({ sql: strings.join("?"), values });
        const err = queryRejectQueue.shift();
        if (err) throw err;
        return queryQueue.shift() ?? [];
      }),
      $executeRawUnsafe: vi.fn(async (sql: string, ...values: unknown[]) => {
        const i = execCalls.length;
        execCalls.push({ sql, values });
        if (execRejectIndexes.has(i)) throw new Error("simulated refresh fail");
        return 0;
      }),
    };
    return { queryCalls, execCalls, queryQueue, queryRejectQueue, execRejectIndexes, prismaMock };
  });

vi.mock("../src/db/client.js", () => ({ prisma: prismaMock }));

import {
  getDropRateByLevel,
  getDropsPerAnchor,
  getDropsPerItemByLevel,
  refreshAll,
  _viewNames,
} from "../src/game/loot-analytics/index.js";

beforeEach(() => {
  queryCalls.length = 0;
  execCalls.length = 0;
  queryQueue.length = 0;
  queryRejectQueue.length = 0;
  execRejectIndexes.clear();
  prismaMock.$queryRaw.mockClear();
  prismaMock.$executeRawUnsafe.mockClear();
});

afterEach(() => {
  // No global state to roll back.
});

describe("getDropRateByLevel", () => {
  it("queries loot_drop_rate_by_level and coerces bigint counts to number", async () => {
    queryQueue.push([
      { player_level: 1, attempts: 100n, drops: 47n, hit_rate: 0.47 },
      { player_level: 2, attempts: 50n, drops: 12n, hit_rate: 0.24 },
    ]);
    const out = await getDropRateByLevel();
    expect(queryCalls).toHaveLength(1);
    expect(queryCalls[0]!.sql).toMatch(/loot_drop_rate_by_level/);
    expect(out).toEqual([
      { player_level: 1, attempts: 100, drops: 47, hit_rate: 0.47 },
      { player_level: 2, attempts: 50, drops: 12, hit_rate: 0.24 },
    ]);
  });

  it("returns an empty array when no rows", async () => {
    queryQueue.push([]);
    const out = await getDropRateByLevel();
    expect(out).toEqual([]);
  });
});

describe("getDropsPerItemByLevel", () => {
  it("queries loot_drops_per_item_by_level and coerces appearances", async () => {
    queryQueue.push([
      { def_id: "potion-red", player_level: 5, appearances: 8n },
      { def_id: "potion-brown", player_level: 20, appearances: 3n },
    ]);
    const out = await getDropsPerItemByLevel();
    expect(queryCalls[0]!.sql).toMatch(/loot_drops_per_item_by_level/);
    expect(out).toEqual([
      { def_id: "potion-red", player_level: 5, appearances: 8 },
      { def_id: "potion-brown", player_level: 20, appearances: 3 },
    ]);
  });
});

describe("getDropsPerAnchor", () => {
  it("queries loot_drops_per_anchor and coerces visits/pickups", async () => {
    queryQueue.push([
      { anchor_id: "centre", visits: 120n, pickups: 45n, hit_rate: 0.375, avg_player_level: 7.5 },
      { anchor_id: "ne", visits: 50n, pickups: 15n, hit_rate: 0.3, avg_player_level: 10.2 },
    ]);
    const out = await getDropsPerAnchor();
    expect(queryCalls[0]!.sql).toMatch(/loot_drops_per_anchor/);
    expect(out).toEqual([
      { anchor_id: "centre", visits: 120, pickups: 45, hit_rate: 0.375, avg_player_level: 7.5 },
      { anchor_id: "ne", visits: 50, pickups: 15, hit_rate: 0.3, avg_player_level: 10.2 },
    ]);
  });
});

describe("refreshAll", () => {
  it("issues one REFRESH MATERIALIZED VIEW CONCURRENTLY per view, in order", async () => {
    await refreshAll();
    expect(execCalls).toHaveLength(3);
    for (let i = 0; i < execCalls.length; i++) {
      expect(execCalls[i]!.sql).toMatch(/REFRESH MATERIALIZED VIEW CONCURRENTLY/);
      expect(execCalls[i]!.sql).toMatch(_viewNames()[i]!);
    }
  });

  it("a failure on one view does not skip the next", async () => {
    execRejectIndexes.add(0); // First view fails.
    await refreshAll();
    // All three were attempted; the second and third succeeded.
    expect(execCalls).toHaveLength(3);
  });
});
