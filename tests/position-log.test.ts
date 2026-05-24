// PositionLog: pure sampling logic + buffered flush, with a mocked
// prisma.positionLog.createMany so we never touch a real DB.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const created: Array<Array<{ at: Date; playerAuth: string; x: number; y: number }>> = [];

vi.mock("../src/db/client.js", () => ({
  prisma: {
    positionLog: {
      createMany: vi.fn(async ({ data }: { data: Array<{ at: Date; playerAuth: string; x: number; y: number }> }) => {
        created.push([...data]);
        return { count: data.length };
      }),
    },
  },
}));

import {
  recordPosition,
  flush,
  clearForPlayer,
  _reset,
  _setConfig,
  _bufferSize,
} from "../src/game/position-log/index.js";

describe("position-log sampling", () => {
  beforeEach(() => {
    _reset();
    created.length = 0;
  });

  afterEach(() => {
    _reset();
  });

  it("writes one row every Nth call per player (default 5)", () => {
    _setConfig({ enabled: true, sampleRate: 5, maxBatch: 1_000_000 });
    for (let i = 0; i < 14; i++) recordPosition("alice", i, i);
    // Calls 5, 10 → 2 rows.
    expect(_bufferSize()).toBe(2);
  });

  it("counts each player independently", () => {
    _setConfig({ enabled: true, sampleRate: 3, maxBatch: 1_000_000 });
    // alice gets 3 calls (one sample), bob gets 6 (two samples).
    for (let i = 0; i < 3; i++) recordPosition("alice", i, i);
    for (let i = 0; i < 6; i++) recordPosition("bob", i, i);
    expect(_bufferSize()).toBe(3);
  });

  it("clearForPlayer resets that player's counter without flushing the buffer", () => {
    _setConfig({ enabled: true, sampleRate: 5, maxBatch: 1_000_000 });
    for (let i = 0; i < 5; i++) recordPosition("alice", i, i);
    expect(_bufferSize()).toBe(1);
    clearForPlayer("alice");
    // First post-clear call is treated as the first sample slot, not the
    // 6th — so 4 more calls won't sample.
    for (let i = 0; i < 4; i++) recordPosition("alice", 100 + i, i);
    expect(_bufferSize()).toBe(1);
    // The 5th call after clear samples.
    recordPosition("alice", 999, 999);
    expect(_bufferSize()).toBe(2);
  });

  it("disabled mode records nothing", () => {
    _setConfig({ enabled: false });
    for (let i = 0; i < 100; i++) recordPosition("alice", i, i);
    expect(_bufferSize()).toBe(0);
  });

  it("sampleRate=1 records every call", () => {
    _setConfig({ enabled: true, sampleRate: 1, maxBatch: 1_000_000 });
    for (let i = 0; i < 4; i++) recordPosition("alice", i, i);
    expect(_bufferSize()).toBe(4);
  });
});

describe("position-log flush", () => {
  beforeEach(() => {
    _reset();
    created.length = 0;
  });

  afterEach(() => {
    _reset();
  });

  it("flush() drains the buffer to createMany and returns the row count", async () => {
    _setConfig({ enabled: true, sampleRate: 1, maxBatch: 1_000_000 });
    recordPosition("alice", 1, 2);
    recordPosition("bob", 3, 4);
    expect(_bufferSize()).toBe(2);
    const wrote = await flush();
    expect(wrote).toBe(2);
    expect(_bufferSize()).toBe(0);
    expect(created).toHaveLength(1);
    expect(created[0]!.map((r) => r.playerAuth)).toEqual(["alice", "bob"]);
  });

  it("flush() on an empty buffer is a no-op", async () => {
    expect(await flush()).toBe(0);
    expect(created).toHaveLength(0);
  });

  it("crossing maxBatch triggers an overflow flush", async () => {
    _setConfig({ enabled: true, sampleRate: 1, maxBatch: 3 });
    recordPosition("alice", 1, 1);
    recordPosition("alice", 2, 2);
    expect(_bufferSize()).toBe(2);
    expect(created).toHaveLength(0);
    recordPosition("alice", 3, 3); // hits maxBatch → schedules flush
    // The overflow flush is a microtask; drain it.
    await Promise.resolve();
    await Promise.resolve();
    expect(_bufferSize()).toBe(0);
    expect(created).toHaveLength(1);
    expect(created[0]!).toHaveLength(3);
  });

  it("flush error drops the rows (doesn't grow the buffer unbounded)", async () => {
    const mod = await import("../src/db/client.js");
    const m = mod.prisma.positionLog.createMany as ReturnType<typeof vi.fn>;
    m.mockRejectedValueOnce(new Error("db down"));
    _setConfig({ enabled: true, sampleRate: 1, maxBatch: 1_000_000 });
    recordPosition("alice", 1, 1);
    const wrote = await flush();
    expect(wrote).toBe(0);
    expect(_bufferSize()).toBe(0);
  });
});
