// Item registry shape + integration test for useItem.
//
// useItem touches the DB via the repo, so we mock @prisma/client + the
// repo entry points. The goal is verifying the high-level contract:
//   - looks up the item
//   - guards on ownership and def lookup
//   - runs effects against a CastContext without `spell`
//   - consumes (destroyItem) on success

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeItem = { id: string; defId: string; ownerAuth: string | null; charges: number | null };
type FakePlayer = { authName: string; level: number; mana: number; manaMax: number };

const items = new Map<string, FakeItem>();
const players = new Map<string, FakePlayer>();
const destroyed: Array<{ itemId: string; fromAuth: string | null; reason: string }> = [];

// Mock prisma client used by useItem.ts directly.
vi.mock("../src/db/client.js", () => ({
  prisma: {
    item: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => items.get(where.id) ?? null),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<FakeItem> }) => {
        const it = items.get(where.id);
        if (it) Object.assign(it, data);
        return it;
      }),
    },
  },
}));

// Mock the repo entry points useItem + restoreMana pull in.
vi.mock("../src/db/repo.js", () => ({
  getPlayer: vi.fn(async (n: string) => players.get(n) ?? null),
  setMana: vi.fn(async (n: string, mana: number) => {
    const p = players.get(n);
    if (p) p.mana = mana;
  }),
  destroyItem: vi.fn(async ({ itemId, fromAuth, reason }: { itemId: string; fromAuth: string | null; reason: string }) => {
    destroyed.push({ itemId, fromAuth, reason });
    const it = items.get(itemId);
    if (it) it.ownerAuth = null;
    return true;
  }),
}));

import { useItem } from "../src/game/items/use.js";
import { listItems, getItemDef } from "../src/game/items/registry.js";
import { onGrid } from "../src/game/session.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("item registry", () => {
  it("includes the canonical consumables (red, brown, rainbow)", () => {
    const ids = listItems().map((d) => d.id).sort();
    expect(ids).toEqual(["potion-brown", "potion-rainbow", "potion-red"]);
  });

  it("every def declares an effects array and a kind", () => {
    for (const def of listItems()) {
      expect(Array.isArray(def.effects)).toBe(true);
      expect(["consumable", "wand", "ring", "weapon", "trinket"]).toContain(def.kind);
    }
  });

  it("getItemDef returns undefined for unknown ids", () => {
    expect(getItemDef("nope")).toBeUndefined();
  });
});

describe("useItem", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    items.clear();
    players.clear();
    destroyed.length = 0;
    onGrid.clear();
    stdoutSpy = silentStdout();
  });

  afterEach(() => stdoutSpy.mockRestore());

  it("rejects when the item doesn't exist", async () => {
    const r = await useItem("alice", "ckno");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("no item");
  });

  it("rejects when the actor doesn't own the item", async () => {
    items.set("ck1", { id: "ck1", defId: "potion-red", ownerAuth: "bob", charges: null });
    const r = await useItem("alice", "ck1");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("wrong owner");
  });

  it("rejects when the def isn't in the registry", async () => {
    items.set("ck1", { id: "ck1", defId: "phantom-def", ownerAuth: "alice", charges: null });
    players.set("alice", { authName: "alice", level: 1, mana: 10, manaMax: 100 });
    onGrid.add("alice");
    const r = await useItem("alice", "ck1");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("unknown def");
  });

  it("runs effects and consumes the item on success", async () => {
    items.set("ck1", { id: "ck1", defId: "potion-red", ownerAuth: "alice", charges: null });
    players.set("alice", { authName: "alice", level: 1, mana: 10, manaMax: 100 });
    onGrid.add("alice");

    const r = await useItem("alice", "ck1");
    expect(r.ok).toBe(true);
    // The restoreMana(50) effect should have raised mana to 60.
    expect(players.get("alice")?.mana).toBe(60);
    // And destroyItem should have logged a CONSUME transfer.
    expect(destroyed).toEqual([{ itemId: "ck1", fromAuth: "alice", reason: "CONSUME" }]);
  });
});
