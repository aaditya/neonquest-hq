// Verifies the stdout serialization of typed Commands. We intercept
// process.stdout.write to capture the line our emitter produces.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emit, say, sayTo, spawnDeathZone } from "../src/armagetron/commands.js";
import { flush, reset } from "../src/armagetron/queue.js";

// Commands now route through the priority queue. Tests call flush() to drain
// it into stdout (which we spy on) so we can assert the serialized lines.
describe("command emitter (stdout serialization)", () => {
  let captured: string[];
  let spy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    reset();
    captured = [];
    spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
      captured.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    reset();
    spy.mockRestore();
  });

  it("emits CONSOLE_MESSAGE for broadcasts (no Admin: prefix in game)", () => {
    say("hello world");
    flush();
    expect(captured).toEqual(["CONSOLE_MESSAGE hello world\n"]);
  });

  it("strips embedded newlines so a single command stays a single line", () => {
    say("line one\nline two");
    flush();
    expect(captured).toEqual(["CONSOLE_MESSAGE line one line two\n"]);
  });

  it("emits CONSOLE_MESSAGE with bracketed recipient for per-player feedback", () => {
    sayTo("alice@forums", "you ok?");
    flush();
    expect(captured).toEqual(["CONSOLE_MESSAGE [alice@forums] you ok?\n"]);
  });

  it("serializes SPAWN_ZONE death with expected fields", () => {
    spawnDeathZone(100, 200, 12);
    flush();
    expect(captured[0]).toMatch(/^SPAWN_ZONE death 100 200 12 -0\.3 0 0 false 15 5 0 12 false\n$/);
  });

  it("threads xdir/ydir/growth from DeathZoneOpts through to the wire format", () => {
    spawnDeathZone(50, 60, 10, { xdir: 42, ydir: -17, growth: -1.5 });
    flush();
    expect(captured[0]).toMatch(/^SPAWN_ZONE death 50 60 10 -1\.5 42 -17 false 15 5 0 10 false\n$/);
  });

  it("emits CYCLE_SPEED override", () => {
    emit({ kind: "CYCLE_SPEED", value: 50 });
    flush();
    expect(captured).toEqual(["CYCLE_SPEED 50\n"]);
  });

  // The per-player CYCLE_BRAKE form is rejected by 0.2.9_alpha (CP17
  // probe) but we still serialise the kind because the `rooted` status
  // emits it; the serializer doesn't get to decide which commands the
  // engine accepts. Keep this test as a serializer-contract check.
  it("serialises per-player CYCLE_BRAKE in the documented engine form", () => {
    emit({ kind: "CYCLE_BRAKE_PLAYER", player: "alice", value: -40 });
    flush();
    expect(captured).toEqual(["CYCLE_BRAKE alice -40\n"]);
  });

  it("serialises TELEPORT as `TELEPORT <player> <x> <y>`", () => {
    emit({ kind: "TELEPORT", player: "alice", x: 123, y: 456 });
    flush();
    expect(captured).toEqual(["TELEPORT alice 123 456\n"]);
  });
});
