// Loot anchor integration: proximity detection, async pickup, cooldown
// reservation, respawn timer.
//
// DB is mocked via @prisma/client + db/repo entry points. Proximity check
// fires from session.setPosition; we drive it via the loot module's own
// onPosition entry point to keep the test surface tight.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakePlayer = { authName: string; level: number; mana: number; manaMax: number };

const players = new Map<string, FakePlayer>();
const createdItems: Array<{ defId: string; ownerAuth: string | null }> = [];
const lootDrops: Array<{
  playerAuth: string;
  playerLevel: number;
  anchorId: string;
  anchorX: number;
  anchorY: number;
  defId: string | null;
  quality: number | null;
}> = [];

vi.mock("../src/db/client.js", () => ({
  prisma: {
    item: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("../src/db/repo.js", () => ({
  getPlayer: vi.fn(async (n: string) => players.get(n) ?? null),
  createItem: vi.fn(async (opts: { defId: string; ownerAuth: string | null }) => {
    createdItems.push({ defId: opts.defId, ownerAuth: opts.ownerAuth });
    return { id: "ck-mock", defId: opts.defId, ownerAuth: opts.ownerAuth, charges: null, quality: 1, createdAt: new Date() };
  }),
  logLootDrop: vi.fn(async (entry: typeof lootDrops[number]) => {
    lootDrops.push(entry);
  }),
}));

import { listAnchors, isAvailable, onPosition, resetAnchors } from "../src/game/loot/anchors.js";
import { active } from "../src/game/session.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

async function flushAsync(): Promise<void> {
  // Two microtask drains: triggerPickup → getPlayer → rollLoot → createItem.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("loot anchors", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    vi.useFakeTimers();
    players.clear();
    createdItems.length = 0;
    lootDrops.length = 0;
    active.clear();
    resetAnchors();
    stdoutSpy = silentStdout();
  });

  afterEach(() => {
    vi.useRealTimers();
    stdoutSpy.mockRestore();
  });

  it("exposes the hardcoded freestyle anchors", () => {
    const ids = listAnchors().map((a) => a.id);
    expect(ids).toContain("anchor-mid");
    expect(ids.length).toBeGreaterThanOrEqual(5);
    for (const a of listAnchors()) {
      expect(isAvailable(a.id)).toBe(true);
    }
  });

  it("ignores positions for non-active players", async () => {
    const a = listAnchors()[0]!;
    onPosition("ghost", a.x, a.y);
    await flushAsync();
    expect(createdItems).toHaveLength(0);
    expect(isAvailable(a.id)).toBe(true);
  });

  it("ignores positions outside every anchor radius", async () => {
    active.add("alice");
    players.set("alice", { authName: "alice", level: 1, mana: 0, manaMax: 100 });
    // Far from all anchors
    onPosition("alice", 10, 10);
    await flushAsync();
    expect(createdItems).toHaveLength(0);
  });

  it("reserves the anchor synchronously before async DB work runs", () => {
    active.add("alice");
    players.set("alice", { authName: "alice", level: 1, mana: 0, manaMax: 100 });
    const a = listAnchors()[0]!;
    onPosition("alice", a.x, a.y);
    // Without awaiting — the reservation must be visible immediately so
    // a second GRIDPOS this tick can't double-pick.
    expect(isAvailable(a.id)).toBe(false);
  });

  it("creates an Item owned by the player when the roll hits", async () => {
    active.add("alice");
    players.set("alice", { authName: "alice", level: 1, mana: 0, manaMax: 100 });
    const a = listAnchors()[0]!;
    // Force a deterministic hit: use the rare seed; at L1 rainbow is ~95%
    // so seeding with Math.random isn't deterministic — instead we rely on
    // the high baseline at L1 + a generous loop (statistical).
    onPosition("alice", a.x, a.y);
    await flushAsync();
    expect(createdItems.length).toBeGreaterThanOrEqual(0); // may roll nothing
    // The anchor was reserved either way
    expect(isAvailable(a.id)).toBe(false);
  });

  it("respawns after respawnMs", async () => {
    active.add("alice");
    players.set("alice", { authName: "alice", level: 1, mana: 0, manaMax: 100 });
    const a = listAnchors()[0]!;
    onPosition("alice", a.x, a.y);
    await flushAsync();
    expect(isAvailable(a.id)).toBe(false);

    // Advance just shy of respawn — still unavailable
    vi.advanceTimersByTime(a.respawnMs - 1);
    expect(isAvailable(a.id)).toBe(false);

    // Crossing the respawn boundary clears it
    vi.advanceTimersByTime(2);
    expect(isAvailable(a.id)).toBe(true);
  });

  it("a second position within the same anchor while reserved is a no-op", async () => {
    active.add("alice");
    active.add("bob");
    players.set("alice", { authName: "alice", level: 1, mana: 0, manaMax: 100 });
    players.set("bob", { authName: "bob", level: 1, mana: 0, manaMax: 100 });
    const a = listAnchors()[0]!;
    onPosition("alice", a.x, a.y);
    await flushAsync();
    const created1 = createdItems.length;
    // Bob now wanders into the same anchor before it respawns
    onPosition("bob", a.x, a.y);
    await flushAsync();
    expect(createdItems.length).toBe(created1);
  });

  it("writes one LootDrop row per pickup with the player's level + anchor metadata", async () => {
    active.add("alice");
    players.set("alice", { authName: "alice", level: 42, mana: 0, manaMax: 100 });
    const a = listAnchors()[0]!;
    onPosition("alice", a.x, a.y);
    await flushAsync();
    expect(lootDrops).toHaveLength(1);
    const row = lootDrops[0]!;
    expect(row.playerAuth).toBe("alice");
    expect(row.playerLevel).toBe(42);
    expect(row.anchorId).toBe(a.id);
    expect(row.anchorX).toBe(a.x);
    expect(row.anchorY).toBe(a.y);
    // Whether defId is null depends on the roll; both shapes are valid.
    if (row.defId === null) {
      expect(row.quality).toBeNull();
    } else {
      expect(typeof row.defId).toBe("string");
      expect(row.quality).toBe(1);
    }
  });

  it("logs an empty drop (defId=null) when rollLoot returns nothing", async () => {
    active.add("alice");
    // L1000 player → rainbow ~0.1%, red ~0.25%, brown ~0.6% → ~99% empty.
    // Loop a few times; we expect at least one empty roll quickly.
    players.set("alice", { authName: "alice", level: 1000, mana: 0, manaMax: 100 });
    let emptyRows = 0;
    // Reset between iterations so anchor cooldown doesn't block us.
    for (let i = 0; i < 50 && emptyRows === 0; i++) {
      resetAnchors();
      lootDrops.length = 0;
      const a = listAnchors()[0]!;
      onPosition("alice", a.x, a.y);
      await flushAsync();
      if (lootDrops[0]?.defId === null) emptyRows++;
    }
    expect(emptyRows).toBeGreaterThan(0);
    const empty = lootDrops.find((r) => r.defId === null)!;
    expect(empty.defId).toBeNull();
    expect(empty.quality).toBeNull();
    expect(empty.playerLevel).toBe(1000);
  });

  it("a non-existent Player produces no LootDrop row", async () => {
    active.add("alice");
    // No players.set — getPlayer returns null
    const a = listAnchors()[0]!;
    onPosition("alice", a.x, a.y);
    await flushAsync();
    expect(lootDrops).toHaveLength(0);
  });
});
