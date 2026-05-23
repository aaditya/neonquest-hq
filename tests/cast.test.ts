// CP3 cast/counter pipeline — pipeline-specific tests. The pure-validation
// smoke lives in tests/spells.test.ts; this file covers the additions:
// status gates, active-casts bookkeeping, and the counter effect.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock db/repo before importing modules that pull it in. This intercepts
// cast.ts (getPlayer, setMana, logCast) and counter.ts (setMana, getPlayer)
// so the tests never touch Prisma.
type FakePlayer = { authName: string; level: number; mana: number; manaMax: number };
const players = new Map<string, FakePlayer>();
const combatLog: Array<Record<string, unknown>> = [];

vi.mock("../src/db/repo.js", () => ({
  getPlayer: vi.fn(async (n: string) => players.get(n) ?? null),
  setMana: vi.fn(async (n: string, mana: number) => {
    const p = players.get(n);
    if (p) p.mana = mana;
  }),
  logCast: vi.fn(async (entry: Record<string, unknown>) => {
    combatLog.push(entry);
  }),
}));

// Imports must come after vi.mock so the mocked module is registered first.
import { cast, validateCast, resetCooldowns, resolveActiveCast } from "../src/game/spells/cast.js";
import { SPELLS } from "../src/game/spells/registry.js";
import * as active from "../src/game/spells/active-casts.js";
import { reset as resetActive } from "../src/game/spells/active-casts.js";
import { reset as resetStatus } from "../src/game/status/state.js";
import { apply as applyStatus } from "../src/game/status/apply.js";
import { reset as resetImmunity } from "../src/game/status/immunity.js";
import { onGrid } from "../src/game/session.js";
import { setPosition } from "../src/game/session.js";
import { reset as resetQueue } from "../src/armagetron/queue.js";

const fireball = SPELLS["fireball"]!;
const ward = SPELLS["ward"]!;

function seedPlayer(name: string, opts: Partial<FakePlayer> = {}): void {
  players.set(name, {
    authName: name,
    level: 10,
    mana: 100,
    manaMax: 200,
    ...opts,
  });
  onGrid.add(name);
  setPosition(name, 200, 200);
}

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("validateCast — CP3 status + active-cast gates", () => {
  it("rejects when the caster has silenced", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 100 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
      silenced: true,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/silenced/i);
  });

  it("rejects when the caster is already mid-cast", () => {
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 100 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
      alreadyCasting: true,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/already casting/i);
  });

  it("respects effectiveManaCost over the base manaCost", () => {
    // Weakened (1.5×) raises fireball's 40 base to 60. Player with 50 mana
    // can pay the base but not the effective cost.
    const r = validateCast({
      spell: fireball,
      player: { level: 10, mana: 50 },
      cooldownExpiresAt: 0,
      nowSec: 100,
      isOnGrid: true,
      effectiveManaCost: 60,
    });
    expect(r.ok).toBe(false);
    expect(r.ok || r.reason).toMatch(/mana/i);
  });
});

describe("active-casts store", () => {
  beforeEach(() => resetActive());

  it("registers a cast and finds it by caster", () => {
    active.register({
      id: "alice#1",
      caster: "alice",
      casterLevel: 5,
      spell: fireball,
      target: { kind: "single", player: "bob", point: null },
      startedAtMs: 1000,
      resolveAtMs: 6000,
      interruptUntilMs: 3000,
      castTimeMs: 5000,
      status: "pending",
    });
    expect(active.get("alice#1")?.caster).toBe("alice");
    expect(active.getActiveForCaster("alice")?.spell.id).toBe("fireball");
  });

  it("findInterruptable matches by category and excludes the caster", () => {
    active.register({
      id: "alice#1", caster: "alice", casterLevel: 5, spell: fireball,
      target: { kind: "single", player: "bob", point: null },
      startedAtMs: 1000, resolveAtMs: 6000, interruptUntilMs: 3000,
      castTimeMs: 5000, status: "pending",
    });
    // bob countering attack-aoe finds alice's fireball
    const m = active.findInterruptable({
      categories: new Set(["attack-aoe"]),
      nowMs: 2500,
      excludeCaster: "bob",
    });
    expect(m?.id).toBe("alice#1");

    // alice trying to counter their own cast finds nothing
    const self = active.findInterruptable({
      categories: new Set(["attack-aoe"]),
      nowMs: 2500,
      excludeCaster: "alice",
    });
    expect(self).toBeUndefined();
  });

  it("findInterruptable skips casts past the interrupt window", () => {
    active.register({
      id: "alice#1", caster: "alice", casterLevel: 5, spell: fireball,
      target: { kind: "single", player: "bob", point: null },
      startedAtMs: 1000, resolveAtMs: 6000, interruptUntilMs: 3000,
      castTimeMs: 5000, status: "pending",
    });
    const m = active.findInterruptable({
      categories: new Set(["attack-aoe"]),
      nowMs: 3500,
      excludeCaster: "bob",
    });
    expect(m).toBeUndefined();
  });

  it("markCountered transitions to the right status", () => {
    active.register({
      id: "alice#1", caster: "alice", casterLevel: 5, spell: fireball,
      target: { kind: "single", player: "bob", point: null },
      startedAtMs: 1000, resolveAtMs: 6000, interruptUntilMs: 3000,
      castTimeMs: 5000, status: "pending",
    });
    active.markCountered("alice#1", "countered-reflect", "bob");
    const c = active.get("alice#1");
    expect(c?.status).toBe("countered-reflect");
    expect(c?.counteredBy).toBe("bob");
  });
});

describe("cast pipeline — counter integration", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    players.clear();
    combatLog.length = 0;
    onGrid.clear();
    resetActive();
    resetStatus();
    resetImmunity();
    resetCooldowns();
    resetQueue();
    stdoutSpy = silentStdout();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-23T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    stdoutSpy.mockRestore();
  });

  it("registers an active cast and defers effects until window closes", async () => {
    seedPlayer("alice", { level: 1, mana: 100 }); // L1 → 5s cast time
    seedPlayer("bob");
    await cast("alice", "fireball");

    const a = active.getActiveForCaster("alice");
    expect(a?.status).toBe("pending");
    expect(a?.castTimeMs).toBeGreaterThan(4000);
    // Mana deducted up-front
    expect(players.get("alice")?.mana).toBe(60);
    // No CombatLog row yet — outcome row is written at resolve.
    expect(combatLog.length).toBe(0);
  });

  it("rejects a second cast from the same caster while one is in window", async () => {
    seedPlayer("alice", { level: 1, mana: 200 });
    seedPlayer("bob");
    await cast("alice", "fireball");
    expect(active.getActiveForCaster("alice")).toBeDefined();
    await cast("alice", "fireball");
    // The reject path writes a CombatLog row with REJECTED.
    expect(combatLog.some((r) => r.result === "REJECTED" && /already/i.test(String(r.reason)))).toBe(true);
  });

  it("ward intercepts an in-window cast and marks it countered-negate", async () => {
    seedPlayer("alice", { level: 1, mana: 100 }); // long cast time
    seedPlayer("bob", { level: 10, mana: 100 });

    await cast("alice", "fireball");           // pending, ~5s window
    expect(active.getActiveForCaster("alice")?.status).toBe("pending");

    await cast("bob", "ward");                 // ward is instant; counters
    expect(active.get(active.getActiveForCaster("alice")?.id ?? "")?.status)
      .toBe("countered-negate");
  });

  it("counter charges mana proportional to the incoming spell", async () => {
    seedPlayer("alice", { level: 1, mana: 100 });
    seedPlayer("bob", { level: 10, mana: 100 });

    await cast("alice", "fireball");           // alice paid 40 mana → 60 left
    await cast("bob", "ward");                 // bob paid base 40, then refund

    // Ward charges 0.7 × incoming.manaCost = 0.7 × 40 = 28 (ceil).
    // Bob started at 100, paid 40 (=60), then refund 12 → 72.
    expect(players.get("bob")?.mana).toBe(72);
  });

  it("ward without an in-flight target eats its full base mana", async () => {
    seedPlayer("alice", { level: 10, mana: 100 });
    // No active cast for ward to intercept.
    await cast("alice", "ward");
    // Ward charged 40 (its base manaCost). No refund.
    expect(players.get("alice")?.mana).toBe(60);
  });

  it("resolveActiveCast writes INTERRUPTED for a negated cast", async () => {
    seedPlayer("alice", { level: 1, mana: 100 });
    seedPlayer("bob", { level: 10, mana: 100 });

    await cast("alice", "fireball");
    const aliceId = active.getActiveForCaster("alice")!.id;
    await cast("bob", "ward");                 // negates alice

    // Drive alice's cast window to close — resolveActiveCast called directly.
    await resolveActiveCast(aliceId);

    expect(combatLog.some(
      (r) => r.caster === "alice" && r.spellId === "fireball" && r.result === "INTERRUPTED",
    )).toBe(true);
  });
});

// CP4 — data-driven gates. The cast.ts validation reads gates off active
// status defs; specific status ids no longer appear in cast.ts. Verifying
// here that applying the canonical statuses produces the expected behaviour
// via the def lookup, not via id-matching.
describe("cast pipeline — CP4 data-driven gates", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    players.clear();
    combatLog.length = 0;
    onGrid.clear();
    resetActive();
    resetStatus();
    resetImmunity();
    resetCooldowns();
    resetQueue();
    stdoutSpy = silentStdout();
  });

  afterEach(() => stdoutSpy.mockRestore());

  it("a silenced caster is rejected even though cast.ts knows no id called 'silenced'", async () => {
    seedPlayer("alice", { level: 10, mana: 100 });
    applyStatus("alice", "silenced");
    await cast("alice", "fireball");
    expect(combatLog.some(
      (r) => r.result === "REJECTED" && /silenced/i.test(String(r.reason)),
    )).toBe(true);
    // No active cast registered, no mana deducted.
    expect(active.getActiveForCaster("alice")).toBeUndefined();
    expect(players.get("alice")?.mana).toBe(100);
  });

  it("confused triggers random-target re-roll at resolve via gates lookup", async () => {
    // We can't easily assert WHICH target gets picked without exposing more
    // hooks, but we can assert the cast succeeds and registers — proving the
    // gates lookup path doesn't crash when a status with randomTargeting=true
    // is active. The actual re-roll is exercised by tests/cast.test.ts CP3
    // resolution path; CP4 only changes the source of truth.
    seedPlayer("alice", { level: 10, mana: 100 });
    seedPlayer("bob");
    applyStatus("alice", "confused");
    await cast("alice", "fireball");
    expect(active.getActiveForCaster("alice")?.status).toBe("pending");
  });
});
