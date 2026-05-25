// Probe-runner unit tests. We don't actually emit to a live engine here
// — we test the catalog shape + that the runner emits markers and raw
// commands in the right order through the queue.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reset as resetQueue, size as queueSize } from "../src/armagetron/queue.js";
import { runProbeSet, maybeRunProbeAtBoot } from "../src/diag/probe.js";
import { PROBES } from "../src/diag/probe-commands.js";

beforeEach(() => {
  resetQueue();
});

afterEach(() => {
  delete process.env["NQ_PROBE_COMMANDS"];
});

describe("probe catalog", () => {
  it("has at least 15 entries (the speculative command surface)", () => {
    expect(PROBES.length).toBeGreaterThanOrEqual(15);
  });

  it("every probe has a unique label", () => {
    const labels = PROBES.map((p) => p.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("every probe has a non-empty command + note", () => {
    for (const p of PROBES) {
      expect(p.command.length).toBeGreaterThan(0);
      expect(p.note.length).toBeGreaterThan(0);
    }
  });

  it("labels are slug-safe (lowercase + dashes only)", () => {
    for (const p of PROBES) {
      expect(p.label).toMatch(/^[a-z][a-z0-9-]*$/);
    }
  });
});

describe("runProbeSet", () => {
  it("emits one marker + one raw command per probe, plus a final done marker", () => {
    // Stub stdout so the queue can flush without spilling probe output
    // into the test runner.
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const count = runProbeSet();
    expect(count).toBe(PROBES.length);

    // Pre-flush snapshot: marker + raw are both UI priority. Final done
    // marker is one more line. 2N + 1 total.
    const before = queueSize();
    expect(before.total).toBe(PROBES.length * 2 + 1);

    stdoutSpy.mockRestore();
  });

  it("maybeRunProbeAtBoot returns false when NQ_PROBE_COMMANDS != 1", () => {
    process.env["NQ_PROBE_COMMANDS"] = "0";
    expect(maybeRunProbeAtBoot()).toBe(false);
    expect(queueSize().total).toBe(0);
  });

  it("maybeRunProbeAtBoot returns true when NQ_PROBE_COMMANDS = 1", () => {
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    process.env["NQ_PROBE_COMMANDS"] = "1";
    expect(maybeRunProbeAtBoot()).toBe(true);
    expect(queueSize().total).toBeGreaterThan(0);
    stdoutSpy.mockRestore();
  });
});
