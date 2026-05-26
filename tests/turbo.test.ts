// Turbo CP18b — TELEPORT-pulse boost along the caster's heading.
//
// Drives the cast effect directly (no DB / cast pipeline), then walks
// turboTick with a fixed clock and verifies the engine commands queued.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  turbo,
  turboTick,
  resetTurboState,
  _activeTurbos,
} from "../src/game/spells/defs/turbo.js";
import { setPosition, onGrid, active } from "../src/game/session.js";
import { flush as flushQueue, reset as resetQueue } from "../src/armagetron/queue.js";
import { resetZones, listZones } from "../src/game/zones/index.js";
import type { CastContext } from "../src/game/spells/types.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

function captureLines(): string[] {
  const lines: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
    lines.push(String(chunk));
    return true;
  });
  return lines;
}

function castCtx(caster: string): CastContext {
  return {
    caster,
    casterLevel: 100,
    target: { kind: "single", player: caster, point: null },
    spell: turbo,
  };
}

function runCast(caster: string): void {
  for (const fx of turbo.effects) void fx(castCtx(caster));
}

describe("turbo (CP18b — TELEPORT pulse along heading)", () => {
  beforeEach(() => {
    resetTurboState();
    resetZones();
    resetQueue();
    onGrid.clear();
    active.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is a self-target buff costing 20 mana with a 12s cooldown", () => {
    expect(turbo.id).toBe("turbo");
    expect(turbo.targeting).toBe("self");
    expect(turbo.category).toBe("buff");
    expect(turbo.manaCost).toBe(20);
    expect(turbo.cooldownSec).toBe(12);
  });

  it("refuses to register a turbo when the caster has no known position", () => {
    silentStdout();
    runCast("alice");
    expect(_activeTurbos()).toEqual([]);
  });

  it("registers a turbo state and a visual zone on cast", () => {
    silentStdout();
    onGrid.add("alice");
    setPosition("alice", 100, 100);

    runCast("alice");

    expect(_activeTurbos()).toEqual(["alice"]);
    const zones = listZones();
    const own = zones.find((z) => z.owner === "alice");
    expect(own).toBeDefined();
    expect(own?.kind).toBe("target");
    expect(own?.x).toBe(100);
    expect(own?.y).toBe(100);
    expect(own?.ttlMs).toBe(4000);
  });

  it("emits TELEPORT along the caster's heading once they move", () => {
    const lines = captureLines();
    onGrid.add("alice");
    setPosition("alice", 100, 100);    // baseline established here

    runCast("alice");
    resetQueue(); // discard the SPAWN_ZONE the cast registered

    // Caster moves +10 on x: heading is (1, 0). STEP=8, so the teleport
    // destination is x = 110 + 1*8 = 118, y = 100.
    setPosition("alice", 110, 100);
    turboTick(50);
    flushQueue();

    expect(lines).toContain("TELEPORT alice 118 100\n");
  });

  it("does not pulse while the caster is stationary", () => {
    const lines = captureLines();
    onGrid.add("alice");
    setPosition("alice", 100, 100);
    runCast("alice");
    resetQueue();

    // Same position as the cast baseline → delta = 0 → no pulse.
    setPosition("alice", 100, 100);
    turboTick(50);
    flushQueue();

    const teleports = lines.filter((l) => l.startsWith("TELEPORT"));
    expect(teleports).toEqual([]);
  });

  it("updates the baseline to the teleport destination so deltas don't compound", () => {
    const lines = captureLines();
    onGrid.add("alice");
    setPosition("alice", 0, 0);
    runCast("alice");
    resetQueue();

    // First tick: alice moved (5, 0). Heading (1,0). Destination 5+8=13.
    setPosition("alice", 5, 0);
    turboTick(50);
    flushQueue();
    expect(lines.filter((l) => l.startsWith("TELEPORT"))).toEqual([
      "TELEPORT alice 13 0\n",
    ]);

    // Now alice's PLAYER_GRIDPOS reports her at (15, 0) — that's +2
    // organic motion from the teleport destination (13,0), NOT +15 from
    // the original cast point. Heading is still (1,0); destination =
    // 15 + 8 = 23.
    setPosition("alice", 15, 0);
    turboTick(100);
    flushQueue();
    expect(lines.filter((l) => l.startsWith("TELEPORT"))).toEqual([
      "TELEPORT alice 13 0\n",
      "TELEPORT alice 23 0\n",
    ]);
  });

  it("clears the turbo state at expiry", () => {
    silentStdout();
    onGrid.add("alice");
    setPosition("alice", 0, 0);

    const before = Date.now();
    runCast("alice");
    expect(_activeTurbos()).toEqual(["alice"]);

    // 4000ms duration; advance the manual clock past it.
    turboTick(before + 5000);
    expect(_activeTurbos()).toEqual([]);
  });

  it("never emits a per-player CYCLE_BRAKE (the broken CP17 path)", () => {
    const lines = captureLines();
    onGrid.add("alice");
    setPosition("alice", 0, 0);

    runCast("alice");
    setPosition("alice", 10, 0);
    turboTick(50);
    flushQueue();

    expect(lines.filter((l) => l.includes("CYCLE_BRAKE"))).toEqual([]);
  });
});
