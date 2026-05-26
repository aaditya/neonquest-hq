// Zone registry (CP18a) — proximity callbacks, lifecycle, ticker emission.
//
// No DB mocks needed: the registry is pure process-side state. We do
// stub stdout so SPAWN_ZONE emissions don't leak into the test output;
// for assertions we spy on the queue instead of parsing engine lines.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  registerZone,
  unregisterZone,
  listZones,
  getZone,
  isInside,
  onPosition,
  clearForPlayer,
  zoneTick,
  resetZones,
} from "../src/game/zones/index.js";
import { onGrid } from "../src/game/session.js";
import { flush as flushQueue, reset as resetQueue } from "../src/armagetron/queue.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("zone registry (CP18a)", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    resetZones();
    resetQueue();
    onGrid.clear();
    stdoutSpy = silentStdout();
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
  });

  it("registers and looks up a zone by id", () => {
    const id = registerZone({ kind: "target", x: 100, y: 100, radius: 5 });
    expect(id).toBe("zone-1");

    const spec = getZone(id);
    expect(spec).toMatchObject({ id: "zone-1", kind: "target", x: 100, y: 100, radius: 5, refreshMs: 1000 });
    expect(listZones()).toHaveLength(1);
  });

  it("rejects duplicate explicit ids", () => {
    registerZone({ id: "anchor-x", kind: "target", x: 0, y: 0, radius: 1 });
    expect(() =>
      registerZone({ id: "anchor-x", kind: "death", x: 0, y: 0, radius: 1 }),
    ).toThrow(/already registered/);
  });

  it("unregisterZone fires onExit for everyone currently inside", () => {
    const exits: string[] = [];
    onGrid.add("alice");
    onGrid.add("bob");

    const id = registerZone({
      kind: "target", x: 0, y: 0, radius: 5,
      onExit: (p) => exits.push(p),
    });
    onPosition("alice", 1, 1);
    onPosition("bob", 2, 2);
    expect(isInside(id, "alice")).toBe(true);
    expect(isInside(id, "bob")).toBe(true);

    unregisterZone(id);
    expect(exits.sort()).toEqual(["alice", "bob"]);
    expect(getZone(id)).toBeUndefined();
  });

  it("onPosition fires onEnter once and onTick repeatedly while inside", () => {
    const enters: string[] = [];
    const ticks: string[] = [];
    onGrid.add("alice");

    const id = registerZone({
      kind: "target", x: 0, y: 0, radius: 5,
      onEnter: (p) => enters.push(p),
      onTick: (p) => ticks.push(p),
    });

    onPosition("alice", 1, 0);   // inside
    onPosition("alice", 2, 0);   // still inside
    onPosition("alice", 3, 0);   // still inside

    expect(enters).toEqual(["alice"]);             // exactly once
    expect(ticks).toEqual(["alice", "alice", "alice"]); // every position
    expect(isInside(id, "alice")).toBe(true);
  });

  it("onPosition fires onExit exactly once when a player leaves", () => {
    const exits: string[] = [];
    onGrid.add("alice");

    const id = registerZone({
      kind: "target", x: 0, y: 0, radius: 5,
      onExit: (p) => exits.push(p),
    });

    onPosition("alice", 1, 0);     // enter
    onPosition("alice", 100, 100); // exit
    onPosition("alice", 200, 200); // already outside — no extra onExit

    expect(exits).toEqual(["alice"]);
    expect(isInside(id, "alice")).toBe(false);
  });

  it("ignores players not on the grid", () => {
    const enters: string[] = [];
    // Alice is not on the grid (still dead / spectating).
    registerZone({
      kind: "target", x: 0, y: 0, radius: 5,
      onEnter: (p) => enters.push(p),
    });
    onPosition("alice", 1, 1);
    expect(enters).toEqual([]);
  });

  it("clearForPlayer fires onExit and drops the player from inside-sets", () => {
    const exits: string[] = [];
    onGrid.add("alice");

    const a = registerZone({ kind: "target", x: 0, y: 0, radius: 5, onExit: (p) => exits.push(`a:${p}`) });
    const b = registerZone({ kind: "fortress", x: 0, y: 0, radius: 5, onExit: (p) => exits.push(`b:${p}`) });
    onPosition("alice", 1, 0);
    expect(isInside(a, "alice")).toBe(true);
    expect(isInside(b, "alice")).toBe(true);

    clearForPlayer("alice");
    expect(exits.sort()).toEqual(["a:alice", "b:alice"]);
    expect(isInside(a, "alice")).toBe(false);
    expect(isInside(b, "alice")).toBe(false);
  });

  it("zoneTick first emission lands once nowMs >= refreshMs (no spurious emit at t=0)", () => {
    const lines: string[] = [];
    stdoutSpy.mockImplementation((chunk: unknown) => {
      lines.push(String(chunk));
      return true;
    });

    registerZone({ kind: "target", x: 100, y: 100, radius: 4, refreshMs: 500 });

    zoneTick(0);     // 0 - 0 = 0, < 500 → no emit
    flushQueue();
    expect(lines).toHaveLength(0);

    zoneTick(499);   // 499 - 0 < 500 → no emit
    flushQueue();
    expect(lines).toHaveLength(0);

    zoneTick(500);   // 500 - 0 >= 500 → emit
    flushQueue();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^SPAWN_ZONE target 100 100 4 /);

    zoneTick(999);   // 999 - 500 < 500 → no emit
    flushQueue();
    expect(lines).toHaveLength(1);

    zoneTick(1000);  // 1000 - 500 >= 500 → emit
    flushQueue();
    expect(lines).toHaveLength(2);
  });

  it('visual: "none" suppresses emission but keeps proximity callbacks', () => {
    const lines: string[] = [];
    stdoutSpy.mockImplementation((chunk: unknown) => {
      lines.push(String(chunk));
      return true;
    });
    const enters: string[] = [];
    onGrid.add("alice");

    registerZone({
      kind: "target", x: 0, y: 0, radius: 5, refreshMs: 100,
      visual: "none",
      onEnter: (p) => enters.push(p),
    });

    zoneTick(100);
    zoneTick(200);
    zoneTick(300);
    flushQueue();
    expect(lines).toEqual([]);    // no engine emission

    onPosition("alice", 1, 0);
    expect(enters).toEqual(["alice"]);   // callbacks still fire
  });

  it("ttlMs expires the zone, fires onExit for everyone inside, and removes it", () => {
    const exits: string[] = [];
    onGrid.add("alice");

    const id = registerZone({
      kind: "death", x: 0, y: 0, radius: 5,
      ttlMs: 200,
      onExit: (p) => exits.push(p),
    });

    onPosition("alice", 1, 1);
    expect(isInside(id, "alice")).toBe(true);

    // The TTL clock starts at registeredAt = Date.now() at registration.
    // Pin the clock past that point so the check is unambiguous.
    const registeredAt = getZone(id)!;
    expect(registeredAt).toBeDefined();
    // Walk far enough past registration that ttl expires regardless of
    // when the test runs.
    zoneTick(Date.now() + 1_000);

    expect(getZone(id)).toBeUndefined();
    expect(exits).toEqual(["alice"]);
  });

  it("default growth pulses the zone from full radius to zero in one refresh cycle", () => {
    const lines: string[] = [];
    stdoutSpy.mockImplementation((chunk: unknown) => {
      lines.push(String(chunk));
      return true;
    });

    registerZone({ kind: "target", x: 0, y: 0, radius: 8, refreshMs: 2000 });
    zoneTick(2000);
    flushQueue();
    // Default growth = -(radius / (refreshMs / 1000)) = -(8 / 2) = -4 per sec.
    // After 2s it has shrunk by 8 → zero. Verify the negative growth landed.
    expect(lines[0]).toMatch(/SPAWN_ZONE target 0 0 8 -4 /);
  });

  it("explicit visual override emits the configured colour + growth", () => {
    const lines: string[] = [];
    stdoutSpy.mockImplementation((chunk: unknown) => {
      lines.push(String(chunk));
      return true;
    });

    registerZone({
      kind: "fortress", x: 50, y: 50, radius: 6, refreshMs: 100,
      visual: { r: 0, g: 12, b: 3, growth: 0 },
    });
    zoneTick(100);
    flushQueue();
    expect(lines[0]).toMatch(/SPAWN_ZONE fortress 50 50 6 0 0 0 false 0 12 3 /);
  });
});
