// Status engine v2 — CP4. Tests the catalog metadata, stacking, immunity,
// data-driven gates, and the counter primitive effects.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_STATUS_CATEGORIES } from "../src/game/status/categories.js";
import { apply, cleanseAll, remove, removeAll } from "../src/game/status/apply.js";
import { setImmune, isImmune, reset as resetImmunity } from "../src/game/status/immunity.js";
import { get, listFor, reset as resetState } from "../src/game/status/state.js";
import { getStatusDef, listStatusIds, listStatuses } from "../src/game/status/registry.js";
import { cleanse, dispel, purify, removeStatus, applyImmunity } from "../src/game/spells/effects/status-primitives.js";
import type { CastContext, ResolvedTarget } from "../src/game/spells/types.js";

function silentStdout() {
  return vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

function selfTarget(name: string): ResolvedTarget {
  return { kind: "single", player: name, point: null };
}

function ctxFor(target: string): CastContext {
  return {
    caster: target,
    casterLevel: 0,
    target: selfTarget(target),
    activeCastId: "test#1",
    // The effects under test don't read spell, so a minimal stub is fine.
    spell: { id: "test", category: "counter", manaCost: 0, cooldownSec: 0, targeting: "self", effects: [] },
  };
}

describe("status v2 — catalog metadata", () => {
  it("registers the 12 canonical statuses", () => {
    const ids = listStatusIds().sort();
    expect(ids).toEqual([
      "bleed", "confused", "doom", "mana-burn", "marked",
      "overclock", "phased", "poison", "rooted", "silenced",
      "slowed", "warded",
    ]);
  });

  it("every def has category + dispellable + stacking", () => {
    for (const def of listStatuses()) {
      expect(ALL_STATUS_CATEGORIES.includes(def.category), `${def.id} category invalid`).toBe(true);
      expect(typeof def.dispellable, `${def.id} dispellable missing`).toBe("boolean");
      expect(["stack", "refresh", "ignore"].includes(def.stacking), `${def.id} stacking invalid`).toBe(true);
    }
  });

  it("hex statuses are not dispellable", () => {
    expect(getStatusDef("doom")?.dispellable).toBe(false);
    expect(getStatusDef("marked")?.dispellable).toBe(false);
  });

  it("silenced declares gates.cantCast", () => {
    expect(getStatusDef("silenced")?.gates?.cantCast).toBe(true);
  });

  it("confused declares gates.randomTargeting", () => {
    expect(getStatusDef("confused")?.gates?.randomTargeting).toBe(true);
  });
});

describe("status v2 — stacking modes", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;
  beforeEach(() => {
    resetState();
    resetImmunity();
    stdoutSpy = silentStdout();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-23T00:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    stdoutSpy.mockRestore();
  });

  it("stack sums remaining duration with the new application", () => {
    const t0 = Date.now();
    // poison is `stack`. First apply for 8s → expires at t0+8s.
    apply("alice", "poison", 8_000);
    const first = get("alice", "poison")!;
    expect(first.expiresAtMs - t0).toBe(8_000);

    // Advance 2s so remaining = 6s. Apply 4s more → expires at t0+2+6+4=12s.
    vi.setSystemTime(new Date(t0 + 2_000));
    apply("alice", "poison", 4_000);
    const second = get("alice", "poison")!;
    expect(second.expiresAtMs - t0).toBe(12_000);
  });

  it("refresh replaces remaining duration", () => {
    const t0 = Date.now();
    // silenced is `refresh`. First apply 10s, then re-apply 3s after 2s
    // → expires at (t0 + 2s) + 3s.
    apply("alice", "silenced", 10_000);
    vi.setSystemTime(new Date(t0 + 2_000));
    apply("alice", "silenced", 3_000);
    const cur = get("alice", "silenced")!;
    expect(cur.expiresAtMs - t0).toBe(5_000);
  });

  it("ignore leaves the original application untouched", () => {
    const t0 = Date.now();
    apply("alice", "doom", 10_000);
    const first = get("alice", "doom")!;
    vi.setSystemTime(new Date(t0 + 2_000));
    apply("alice", "doom", 999_000);
    const second = get("alice", "doom")!;
    expect(second.expiresAtMs).toBe(first.expiresAtMs);
  });
});

describe("status v2 — immunity", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;
  beforeEach(() => {
    resetState();
    resetImmunity();
    stdoutSpy = silentStdout();
  });
  afterEach(() => stdoutSpy.mockRestore());

  it("blocks new statuses of the immunised category", () => {
    setImmune("alice", "dot", 10_000);
    apply("alice", "poison", 5_000);
    expect(get("alice", "poison")).toBeUndefined();
  });

  it("doesn't block statuses outside the category", () => {
    setImmune("alice", "dot", 10_000);
    apply("alice", "silenced", 5_000);
    expect(get("alice", "silenced")).toBeDefined();
  });

  it("isImmune lazy-expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-23T00:00:00Z"));
    setImmune("alice", "dot", 500);
    expect(isImmune("alice", "dot")).toBe(true);
    vi.setSystemTime(new Date("2026-05-23T00:00:01Z"));
    expect(isImmune("alice", "dot")).toBe(false);
    vi.useRealTimers();
  });
});

describe("status v2 — counter primitives", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;
  beforeEach(() => {
    resetState();
    resetImmunity();
    stdoutSpy = silentStdout();
  });
  afterEach(() => stdoutSpy.mockRestore());

  it("cleanse removes every dispellable status, leaving hexes", () => {
    apply("alice", "poison");
    apply("alice", "silenced");
    apply("alice", "doom"); // hex, not dispellable
    cleanse()(ctxFor("alice"));
    const remaining = listFor("alice").map((s) => s.id).sort();
    expect(remaining).toEqual(["doom"]);
  });

  it("cleanse with a category filter only removes that category", () => {
    apply("alice", "poison");      // dot
    apply("alice", "silenced");    // cc
    cleanse("dot")(ctxFor("alice"));
    const remaining = listFor("alice").map((s) => s.id);
    expect(remaining).toContain("silenced");
    expect(remaining).not.toContain("poison");
  });

  it("purify removes everything in the given category, dispellable only", () => {
    apply("alice", "poison");
    apply("alice", "mana-burn");
    apply("alice", "doom");
    purify("dot")(ctxFor("alice"));
    expect(get("alice", "poison")).toBeUndefined();
    expect(get("alice", "mana-burn")).toBeUndefined();
    expect(get("alice", "doom")).toBeDefined();
  });

  it("dispel removes one cc/debuff status, leaving dots untouched", () => {
    apply("alice", "poison");      // dot, dispellable
    apply("alice", "silenced");    // cc, dispellable
    dispel()(ctxFor("alice"));
    expect(get("alice", "poison")).toBeDefined();
    expect(get("alice", "silenced")).toBeUndefined();
  });

  it("removeStatus targets a specific id", () => {
    apply("alice", "poison");
    apply("alice", "silenced");
    removeStatus("silenced")(ctxFor("alice"));
    expect(get("alice", "poison")).toBeDefined();
    expect(get("alice", "silenced")).toBeUndefined();
  });

  it("applyImmunity blocks subsequent applies in that category", () => {
    applyImmunity("dot", 10_000)(ctxFor("alice"));
    apply("alice", "poison");
    expect(get("alice", "poison")).toBeUndefined();
    apply("alice", "silenced"); // different category
    expect(get("alice", "silenced")).toBeDefined();
  });
});

describe("status v2 — removeAll lifecycle hook", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;
  beforeEach(() => {
    resetState();
    resetImmunity();
    stdoutSpy = silentStdout();
  });
  afterEach(() => stdoutSpy.mockRestore());

  it("clears every active status regardless of id", () => {
    apply("alice", "poison");
    apply("alice", "silenced");
    apply("alice", "marked");
    expect(listFor("alice").length).toBe(3);
    removeAll("alice");
    expect(listFor("alice").length).toBe(0);
  });
});

describe("status v2 — phased self-immunises", () => {
  let stdoutSpy: ReturnType<typeof silentStdout>;
  beforeEach(() => {
    resetState();
    resetImmunity();
    stdoutSpy = silentStdout();
  });
  afterEach(() => stdoutSpy.mockRestore());

  it("apply(phased) blocks subsequent cc/debuff/dot applications", () => {
    apply("alice", "phased");
    apply("alice", "poison");
    expect(get("alice", "poison")).toBeUndefined();
    apply("alice", "silenced");
    expect(get("alice", "silenced")).toBeUndefined();
    apply("alice", "slowed");
    expect(get("alice", "slowed")).toBeUndefined();
  });
});
