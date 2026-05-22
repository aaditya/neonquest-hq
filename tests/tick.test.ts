import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { register, reset, start, stop, tickOnce, TICK_MS } from "../src/runtime/tick.js";

describe("unified tick loop", () => {
  beforeEach(() => {
    reset();
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it("invokes every registered ticker on each tick by default", () => {
    const a = vi.fn();
    const b = vi.fn();
    register({ name: "a", tick: a });
    register({ name: "b", tick: b });
    tickOnce();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    tickOnce();
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
  });

  it("respects everyN for slower-cadence tickers", () => {
    const slow = vi.fn();
    register({ name: "slow", everyN: 5, tick: slow });
    for (let i = 0; i < 4; i++) tickOnce();
    expect(slow).not.toHaveBeenCalled();
    tickOnce();
    expect(slow).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 9; i++) tickOnce();
    expect(slow).toHaveBeenCalledTimes(2);
  });

  it("isolates errors so a broken ticker doesn't stop others", () => {
    const broken = vi.fn(() => {
      throw new Error("boom");
    });
    const fine = vi.fn();
    register({ name: "broken", tick: broken });
    register({ name: "fine", tick: fine });
    expect(() => tickOnce()).not.toThrow();
    expect(broken).toHaveBeenCalledTimes(1);
    expect(fine).toHaveBeenCalledTimes(1);
  });

  it("drives tickers from the real setInterval when started", () => {
    vi.useFakeTimers();
    const fast = vi.fn();
    register({ name: "fast", tick: fast });
    start();
    vi.advanceTimersByTime(TICK_MS * 3);
    expect(fast).toHaveBeenCalledTimes(3);
  });
});
