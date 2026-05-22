import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apply, remove, removeAll } from "../src/game/status/apply.js";
import { get, listFor, reset } from "../src/game/status/state.js";
import { register, reset as resetTick, tickOnce } from "../src/runtime/tick.js";
import { registerStatusTicker } from "../src/game/status/tick.js";
import { reset as resetQueue, flush as flushQueue } from "../src/armagetron/queue.js";

// We mock stdout for these tests because status onApply/onExpire emit
// per-player physics commands.
function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("status engine", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;

  beforeEach(() => {
    reset();
    resetTick();
    resetQueue();
    stdoutSpy = silentStdout();
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
  });

  it("apply / remove are reflected in listFor", () => {
    apply("alice", "poison");
    expect(listFor("alice").map((s) => s.id)).toEqual(["poison"]);
    remove("alice", "poison");
    expect(listFor("alice")).toEqual([]);
  });

  it("re-applying refreshes duration", () => {
    apply("alice", "poison", 5_000);
    const first = get("alice", "poison");
    const firstExpire = first?.expiresAtMs ?? 0;
    // Sleep a moment in virtual time
    apply("alice", "poison", 10_000);
    const second = get("alice", "poison");
    expect(second?.expiresAtMs).toBeGreaterThan(firstExpire);
  });

  it("expires automatically when the ticker is driven past duration", () => {
    vi.useFakeTimers();
    const start = Date.now();
    apply("bob", "poison", 200); // very short
    registerStatusTicker();
    // Advance virtual time past the duration
    vi.setSystemTime(start + 300);
    tickOnce();
    expect(get("bob", "poison")).toBeUndefined();
    vi.useRealTimers();
  });

  it("removeAll clears every status on a player", () => {
    apply("carol", "poison");
    apply("carol", "overclock");
    expect(listFor("carol").length).toBe(2);
    removeAll("carol");
    expect(listFor("carol")).toEqual([]);
  });

  it("emits CYCLE_RUBBER_PLAYER on poison ticks", () => {
    apply("dave", "poison", 60_000);
    registerStatusTicker();
    // Poison declares tickEveryMs=1000. At TICK_MS=33 that's 30 ticks per
    // onTick invocation. Drive 30 to fire it once.
    for (let i = 0; i < 30; i++) tickOnce();
    flushQueue();
    const writes = stdoutSpy.mock.calls.map((args) => String(args[0]));
    expect(writes.some((w) => w.startsWith("CYCLE_RUBBER dave "))).toBe(true);
  });
});
