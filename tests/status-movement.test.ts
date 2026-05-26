// CP18c — status rewrites onto TELEPORT pulses.
//
// overclock / slowed / rooted used to emit per-player CYCLE_* commands
// that 0.2.9_alpha rejects (CP17 finding). The rewrites drive each status
// via its onTick callback emitting TELEPORT.
//
// We drive the status ticker (registerStatusTicker → tickOnce) at the
// 33ms cadence the engine uses, and walk enough ticks to cross each
// status's tickEveryMs.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apply, removeAll } from "../src/game/status/apply.js";
import { reset as resetStatusState } from "../src/game/status/state.js";
import { registerStatusTicker } from "../src/game/status/tick.js";
import { reset as resetTickers, tickOnce, TICK_MS } from "../src/runtime/tick.js";
import { reset as resetQueue, flush as flushQueue } from "../src/armagetron/queue.js";
import { setPosition } from "../src/game/positions.js";
import { _resetOverclockState } from "../src/game/status/effects/overclock.js";
import { _resetSlowedState } from "../src/game/status/effects/slowed.js";
import { _resetRootedState, rooted } from "../src/game/status/effects/rooted.js";
import { _resetPoisonState } from "../src/game/status/effects/poison.js";
import { _resetBleedState } from "../src/game/status/effects/bleed.js";

function captureLines(): string[] {
  const lines: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
    lines.push(String(chunk));
    return true;
  });
  return lines;
}

function ticksFor(ms: number): number {
  return Math.ceil(ms / TICK_MS);
}

describe("CP18c — status movement rewrites", () => {
  beforeEach(() => {
    resetStatusState();
    resetTickers();
    resetQueue();
    _resetOverclockState();
    _resetSlowedState();
    _resetRootedState();
    _resetPoisonState();
    _resetBleedState();
    registerStatusTicker();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ----- overclock --------------------------------------------------------

  describe("overclock (buff)", () => {
    it("teleports the player FORWARD along their heading on tick", () => {
      const lines = captureLines();
      setPosition("alice", 0, 0, 0);
      apply("alice", "overclock");

      // Move alice +10 on x.
      setPosition("alice", 10, 0, 0);
      // overclock tickEveryMs=200 → ~6 frames at TICK_MS=33.
      for (let i = 0; i < ticksFor(200); i++) tickOnce();
      flushQueue();

      // Step is +6; destination is 10 + 1*6 = 16.
      const teleports = lines.filter((l) => l.startsWith("TELEPORT"));
      expect(teleports).toContain("TELEPORT alice 16 0\n");
    });

    it("does not emit CYCLE_SPEED_PLAYER (the dead CP17 path)", () => {
      const lines = captureLines();
      setPosition("alice", 0, 0, 0);
      apply("alice", "overclock");
      setPosition("alice", 5, 0, 0);
      for (let i = 0; i < ticksFor(200); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.includes("CYCLE_SPEED"))).toEqual([]);
    });
  });

  // ----- slowed -----------------------------------------------------------

  describe("slowed (debuff)", () => {
    it("teleports the player BACKWARD along their heading on tick", () => {
      const lines = captureLines();
      setPosition("bob", 100, 100, 0);
      apply("bob", "slowed");

      // Bob moves +10 on x. Heading (1, 0). Step -4. Dest = 110 - 4 = 106.
      setPosition("bob", 110, 100, 0);
      for (let i = 0; i < ticksFor(200); i++) tickOnce();
      flushQueue();

      const teleports = lines.filter((l) => l.startsWith("TELEPORT"));
      expect(teleports).toContain("TELEPORT bob 106 100\n");
    });

    it("doesn't pull a stationary player", () => {
      const lines = captureLines();
      setPosition("bob", 100, 100, 0);
      apply("bob", "slowed");

      // Same position — no delta to react to.
      setPosition("bob", 100, 100, 0);
      for (let i = 0; i < ticksFor(200); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.startsWith("TELEPORT"))).toEqual([]);
    });
  });

  // ----- rooted -----------------------------------------------------------

  describe("rooted (cc)", () => {
    it("snaps the player back to the anchor captured on apply", () => {
      const lines = captureLines();
      setPosition("carol", 50, 50, 0);
      apply("carol", "rooted");

      // Carol tries to move +10 on x. Each tick should snap her back.
      setPosition("carol", 60, 50, 0);
      // tickEveryMs=50 → 2 frames is enough at TICK_MS=33.
      for (let i = 0; i < ticksFor(50); i++) tickOnce();
      flushQueue();

      const teleports = lines.filter((l) => l.startsWith("TELEPORT"));
      expect(teleports).toContain("TELEPORT carol 50 50\n");
    });

    it("does not emit when the player is already on the anchor", () => {
      const lines = captureLines();
      setPosition("carol", 50, 50, 0);
      apply("carol", "rooted");

      // Carol stays put. No teleport should fire (anchor == current).
      setPosition("carol", 50, 50, 0);
      for (let i = 0; i < ticksFor(50); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.startsWith("TELEPORT"))).toEqual([]);
    });

    it("does not emit CYCLE_BRAKE_PLAYER (the dead CP17 path)", () => {
      const lines = captureLines();
      setPosition("carol", 50, 50, 0);
      apply("carol", "rooted");
      setPosition("carol", 60, 50, 0);
      for (let i = 0; i < ticksFor(50); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.includes("CYCLE_BRAKE"))).toEqual([]);
    });

    it("preserves the cantCast gate (cc lockout still applies)", () => {
      // The gates check happens in cast.ts via status defs; we just verify
      // the def is still configured for cantCast.
      expect(rooted.gates?.cantCast).toBe(true);
    });
  });

  // ----- poison -----------------------------------------------------------

  describe("poison (dot)", () => {
    it("spawns a death zone BEHIND the player along their heading", () => {
      const lines = captureLines();
      setPosition("eve", 100, 100, 0);
      apply("eve", "poison", 60_000);

      // Eve moves +10 on x. Heading (1, 0). TRAIL_OFFSET=5.
      // Zone spawn at cur - heading*5 = (110-5, 100) = (105, 100).
      setPosition("eve", 110, 100, 0);
      for (let i = 0; i < ticksFor(1000); i++) tickOnce();
      flushQueue();

      const deathZones = lines.filter((l) => l.startsWith("SPAWN_ZONE death"));
      expect(deathZones.length).toBeGreaterThanOrEqual(1);
      // SPAWN_ZONE death <x> <y> <radius> <growth> ...
      expect(deathZones[0]).toMatch(/^SPAWN_ZONE death 105 100 3 -3 /);
    });

    it("does not pulse for a stationary player", () => {
      const lines = captureLines();
      setPosition("eve", 0, 0, 0);
      apply("eve", "poison", 60_000);

      setPosition("eve", 0, 0, 0); // no movement
      for (let i = 0; i < ticksFor(1000); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.startsWith("SPAWN_ZONE death"))).toEqual([]);
    });

    it("does not emit CYCLE_RUBBER_PLAYER (the dead CP17 path)", () => {
      const lines = captureLines();
      setPosition("eve", 0, 0, 0);
      apply("eve", "poison", 60_000);
      setPosition("eve", 10, 0, 0);
      for (let i = 0; i < ticksFor(1000); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.includes("CYCLE_RUBBER"))).toEqual([]);
    });
  });

  // ----- bleed ------------------------------------------------------------

  describe("bleed (dot)", () => {
    it("spawns a tighter, larger death zone on a faster cadence", () => {
      const lines = captureLines();
      setPosition("frank", 200, 200, 0);
      apply("frank", "bleed", 60_000);

      // Frank moves +10 on x. Heading (1, 0). TRAIL_OFFSET=3, radius=4.
      // Zone at cur - heading*3 = (210-3, 200) = (207, 200), radius 4.
      setPosition("frank", 210, 200, 0);
      for (let i = 0; i < ticksFor(500); i++) tickOnce();
      flushQueue();

      const deathZones = lines.filter((l) => l.startsWith("SPAWN_ZONE death"));
      expect(deathZones.length).toBeGreaterThanOrEqual(1);
      expect(deathZones[0]).toMatch(/^SPAWN_ZONE death 207 200 4 -8 /);
    });

    it("does not emit CYCLE_RUBBER_PLAYER", () => {
      const lines = captureLines();
      setPosition("frank", 0, 0, 0);
      apply("frank", "bleed", 60_000);
      setPosition("frank", 10, 0, 0);
      for (let i = 0; i < ticksFor(500); i++) tickOnce();
      flushQueue();

      expect(lines.filter((l) => l.includes("CYCLE_RUBBER"))).toEqual([]);
    });
  });

  // ----- cleanup paths ----------------------------------------------------

  describe("lifecycle", () => {
    it("removeAll wipes baselines and stops pulses", () => {
      const lines = captureLines();
      setPosition("dave", 0, 0, 0);
      apply("dave", "overclock");
      setPosition("dave", 5, 0, 0);

      removeAll("dave");
      resetQueue();
      lines.length = 0;

      // After removal, further movement should NOT trigger any teleport.
      setPosition("dave", 20, 0, 0);
      for (let i = 0; i < ticksFor(200); i++) tickOnce();
      flushQueue();
      expect(lines.filter((l) => l.startsWith("TELEPORT"))).toEqual([]);
    });
  });
});
