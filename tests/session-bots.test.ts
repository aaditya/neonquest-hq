// Session bot tracking (CP10). Verifies that PLAYER_AI_ENTERED routes
// bots into `onGrid` + `bots` without touching the DB, that PLAYER_LEFT
// cleans up either path, and that ROUND_STARTED refills onGrid from
// both humans and bots.
//
// session.ts imports getOrCreatePlayer transitively; mocking db/client
// is enough to keep that import inert. onBotEntered itself doesn't
// touch the DB.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/db/client.js", () => ({
  prisma: {
    item: { findUnique: vi.fn(), update: vi.fn() },
    positionLog: { createMany: vi.fn(async () => ({ count: 0 })) },
  },
}));

vi.mock("../src/db/repo.js", () => ({
  getOrCreatePlayer: vi.fn(async (name: string) => ({
    authName: name, level: 0, xp: 0, mana: 100, manaMax: 100, items: [],
  })),
  getPlayer: vi.fn(async () => null),
  createItem: vi.fn(),
  logLootDrop: vi.fn(),
}));

import {
  active,
  bots,
  onGrid,
  onBotEntered,
  onPlayerEntered,
  onPlayerLeft,
  onRoundStarted,
} from "../src/game/session.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("session — bot tracking", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    active.clear();
    bots.clear();
    onGrid.clear();
    stdoutSpy = silentStdout();
  });

  afterEach(() => stdoutSpy.mockRestore());

  it("onBotEntered adds the bot to bots + onGrid, not active", () => {
    onBotEntered("gdb", "GDB the AI");
    expect(bots.has("gdb")).toBe(true);
    expect(onGrid.has("gdb")).toBe(true);
    expect(active.has("gdb")).toBe(false);
  });

  it("PLAYER_LEFT drops the bot from every slice", async () => {
    onBotEntered("gdb", "GDB");
    await onPlayerLeft("gdb");
    expect(bots.has("gdb")).toBe(false);
    expect(onGrid.has("gdb")).toBe(false);
    expect(active.has("gdb")).toBe(false);
  });

  it("PLAYER_LEFT for a human also clears bots set safely (no crash)", async () => {
    await onPlayerEntered("alice", "10.0.0.1", "Alice");
    expect(active.has("alice")).toBe(true);
    expect(bots.has("alice")).toBe(false);
    await onPlayerLeft("alice");
    expect(active.has("alice")).toBe(false);
    expect(bots.has("alice")).toBe(false);
  });

  it("ROUND_STARTED refills onGrid from both humans and bots", async () => {
    await onPlayerEntered("alice", "10.0.0.1", "Alice");
    onBotEntered("gdb", "GDB");
    // Simulate a death clearing onGrid for both
    onGrid.clear();
    onRoundStarted();
    expect(onGrid.has("alice")).toBe(true);
    expect(onGrid.has("gdb")).toBe(true);
  });

  it("a bot in onGrid is eligible for random-other targeting", async () => {
    await onPlayerEntered("alice", "10.0.0.1", "Alice");
    onBotEntered("gdb", "GDB");
    // The targeting strategy lives in src/game/targeting; we don't import
    // it here to keep the test small, but the invariant under test is
    // "onGrid contains both alice and gdb so pickRandomOther(alice) can
    // return gdb." Lock that explicitly.
    expect(onGrid.has("alice")).toBe(true);
    expect(onGrid.has("gdb")).toBe(true);
    const others = [...onGrid].filter((n) => n !== "alice");
    expect(others).toContain("gdb");
  });
});
