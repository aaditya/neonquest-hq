import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enqueue, flush, MAX_PER_TICK, Priority, reset, size } from "../src/armagetron/queue.js";

describe("command queue", () => {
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

  it("flushes Gameplay before Ui before Fx, FIFO within priority", () => {
    enqueue("fx-1", Priority.Fx);
    enqueue("ui-1", Priority.Ui);
    enqueue("gameplay-1", Priority.Gameplay);
    enqueue("ui-2", Priority.Ui);
    enqueue("gameplay-2", Priority.Gameplay);
    enqueue("fx-2", Priority.Fx);

    flush();
    expect(captured.map((s) => s.trim())).toEqual([
      "gameplay-1",
      "gameplay-2",
      "ui-1",
      "ui-2",
      "fx-1",
      "fx-2",
    ]);
  });

  it("Critical bypasses the queue and writes immediately", () => {
    enqueue("ui-first", Priority.Ui);
    enqueue("critical-bypass", Priority.Critical);
    // Critical should already be in captured even though we haven't flushed.
    expect(captured.map((s) => s.trim())).toEqual(["critical-bypass"]);
    flush();
    expect(captured.map((s) => s.trim())).toEqual(["critical-bypass", "ui-first"]);
  });

  it("caps writes per flush and leaves the rest queued", () => {
    for (let i = 0; i < 5; i++) enqueue(`ui-${i}`, Priority.Ui);
    const written = flush(3);
    expect(written).toBe(3);
    expect(size().total).toBe(2);
    expect(captured.length).toBe(3);
    flush(10);
    expect(size().total).toBe(0);
    expect(captured.length).toBe(5);
  });

  it("MAX_PER_TICK is the default cap", () => {
    for (let i = 0; i < MAX_PER_TICK + 5; i++) enqueue(`m-${i}`, Priority.Gameplay);
    flush();
    expect(captured.length).toBe(MAX_PER_TICK);
    expect(size().total).toBe(5);
  });
});
