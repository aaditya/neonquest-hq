// Retention sweep tests. We mock prisma.$executeRaw and inspect both the
// invocation count (proves batching) and the per-table cutoff math.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface ExecCall {
  sql: string;
  args: unknown[];
}
const calls: ExecCall[] = [];
let queuedReturns: number[] = [];

vi.mock("../src/db/client.js", () => ({
  prisma: {
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...args: unknown[]) => {
      calls.push({ sql: strings.join("?"), args });
      // Default 0; tests can queue specific return values.
      return queuedReturns.length > 0 ? queuedReturns.shift()! : 0;
    }),
  },
}));

import { sweepOnce, _reset, _setConfig } from "../src/game/retention/index.js";

beforeEach(() => {
  calls.length = 0;
  queuedReturns = [];
  _reset();
});

afterEach(() => {
  _reset();
});

describe("retention sweep", () => {
  it("no rows past cutoff → zero deletions, one DELETE per table", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 30, lootDropDays: 30,
      batchSize: 1000, maxIterationsPerSweep: 5,
    });
    const stats = await sweepOnce(new Date("2026-05-25T00:00:00Z"));
    expect(stats).toEqual({ positionLog: 0, combatLog: 0, lootDrop: 0 });
    // One probe DELETE per enabled table; loop exits since deleted < batchSize.
    expect(calls).toHaveLength(3);
  });

  it("partial batch ends the per-table loop", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 0, lootDropDays: 0,
      batchSize: 1000, maxIterationsPerSweep: 10,
    });
    queuedReturns = [400]; // 400 < 1000 → stops after one iteration.
    const stats = await sweepOnce();
    expect(stats.positionLog).toBe(400);
    expect(calls).toHaveLength(1);
  });

  it("a full batch triggers another iteration until partial or cap", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 0, lootDropDays: 0,
      batchSize: 1000, maxIterationsPerSweep: 10,
    });
    queuedReturns = [1000, 1000, 250]; // 1000 + 1000 + 250 = 2250, then partial stops it.
    const stats = await sweepOnce();
    expect(stats.positionLog).toBe(2250);
    expect(calls).toHaveLength(3);
  });

  it("respects maxIterationsPerSweep — never runs forever", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 0, lootDropDays: 0,
      batchSize: 100, maxIterationsPerSweep: 3,
    });
    queuedReturns = [100, 100, 100, 100, 100]; // infinite-feeling source.
    const stats = await sweepOnce();
    // Three iterations × 100 = 300, even though more rows exist.
    expect(stats.positionLog).toBe(300);
    expect(calls).toHaveLength(3);
  });

  it("retentionDays = 0 disables that table entirely", async () => {
    _setConfig({
      positionLogDays: 0, combatLogDays: 30, lootDropDays: 0,
      batchSize: 1000, maxIterationsPerSweep: 5,
    });
    const stats = await sweepOnce();
    expect(stats.positionLog).toBe(0);
    expect(stats.lootDrop).toBe(0);
    // Only CombatLog is probed; the two disabled tables emit no SQL.
    expect(calls).toHaveLength(1);
    expect(calls[0]!.sql).toMatch(/CombatLog/);
  });

  it("cutoff is now - retentionDays for each table", async () => {
    _setConfig({
      positionLogDays: 7, combatLogDays: 30, lootDropDays: 60,
      batchSize: 1000, maxIterationsPerSweep: 1,
    });
    const now = new Date("2026-05-25T00:00:00Z");
    await sweepOnce(now);
    const cutoffs = calls.map((c) => c.args[0] as Date);
    expect(cutoffs[0]!.toISOString()).toBe("2026-05-18T00:00:00.000Z"); // -7d
    expect(cutoffs[1]!.toISOString()).toBe("2026-04-25T00:00:00.000Z"); // -30d
    expect(cutoffs[2]!.toISOString()).toBe("2026-03-26T00:00:00.000Z"); // -60d
  });

  it("each DELETE is parameterised with cutoff and batchSize", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 0, lootDropDays: 0,
      batchSize: 500, maxIterationsPerSweep: 1,
    });
    await sweepOnce();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.args).toHaveLength(2);
    expect(calls[0]!.args[0]).toBeInstanceOf(Date);
    expect(calls[0]!.args[1]).toBe(500);
  });

  it("rejecting executeRaw bubbles up so the ticker can log + retry next sweep", async () => {
    _setConfig({
      positionLogDays: 30, combatLogDays: 0, lootDropDays: 0,
      batchSize: 1000, maxIterationsPerSweep: 1,
    });
    const mod = await import("../src/db/client.js");
    const exec = mod.prisma.$executeRaw as ReturnType<typeof vi.fn>;
    exec.mockRejectedValueOnce(new Error("db down"));
    await expect(sweepOnce()).rejects.toThrow(/db down/);
  });
});
