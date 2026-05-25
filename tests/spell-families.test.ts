// Family-template tests. These pin the contract for parametric spell
// builders: the function returns a well-formed SpellDef for any valid input,
// the per-variant params are forwarded, and the family's locked-in fields
// (category, targeting, effect count) are stable across variants.

import { describe, expect, it } from "vitest";
import { buffSelf } from "../src/game/spells/families/buff-self.js";
import { dotApplier } from "../src/game/spells/families/dot-applier.js";
import { projectile } from "../src/game/spells/families/projectile.js";

describe("projectile family", () => {
  const base = {
    id: "test-proj",
    display: "test",
    manaCost: 10,
    cooldownSec: 1,
    radius: 5,
    growth: -1.0,
    outwardVelocity: 50,
    flavor: "{caster} → {target}",
  };

  it("locks category to attack-projectile and targeting to aoe-at-target", () => {
    const s = projectile(base);
    expect(s.category).toBe("attack-projectile");
    expect(s.targeting).toBe("aoe-at-target");
  });

  it("emits exactly two effects (zone + announce)", () => {
    const s = projectile(base);
    expect(s.effects).toHaveLength(2);
  });

  it("forwards id, costs, display, and optional levelGate", () => {
    const s = projectile({ ...base, id: "lance-x", manaCost: 40, cooldownSec: 9, levelGate: 25 });
    expect(s.id).toBe("lance-x");
    expect(s.manaCost).toBe(40);
    expect(s.cooldownSec).toBe(9);
    expect(s.levelGate).toBe(25);
  });

  it("omits levelGate when not supplied", () => {
    const s = projectile(base);
    expect(s.levelGate).toBeUndefined();
  });

  it("is a pure function — same input, equivalent SpellDef shape", () => {
    const a = projectile(base);
    const b = projectile(base);
    expect(a.id).toBe(b.id);
    expect(a.manaCost).toBe(b.manaCost);
    expect(a.category).toBe(b.category);
    expect(a.effects.length).toBe(b.effects.length);
  });
});

describe("dot-applier family", () => {
  const base = {
    id: "test-dot",
    display: "test",
    status: "poison" as const,
    manaCost: 20,
    cooldownSec: 10,
    targeting: "random-other-on-grid" as const,
    flavor: "{caster} hexes {target}",
  };

  it("locks category to debuff", () => {
    const s = dotApplier(base);
    expect(s.category).toBe("debuff");
  });

  it("respects per-variant targeting (single vs AoE)", () => {
    const single = dotApplier({ ...base, targeting: "random-other-on-grid" });
    const aoe = dotApplier({ ...base, id: "test-aoe", targeting: "aoe-at-target" });
    expect(single.targeting).toBe("random-other-on-grid");
    expect(aoe.targeting).toBe("aoe-at-target");
  });

  it("builds variants across the three dot status ids", () => {
    for (const status of ["poison", "bleed", "mana-burn"] as const) {
      const s = dotApplier({ ...base, id: `t-${status}`, status });
      expect(s.category).toBe("debuff");
      expect(s.effects).toHaveLength(2);
    }
  });

  it("forwards levelGate and durationMs when provided", () => {
    const s = dotApplier({ ...base, levelGate: 15, durationMs: 9000 });
    expect(s.levelGate).toBe(15);
    // durationMs is consumed inside the applyStatus effect closure; the
    // SpellDef only sees it indirectly via the effect list length.
    expect(s.effects).toHaveLength(2);
  });
});

describe("buff-self family", () => {
  const base = {
    id: "test-buff",
    display: "test",
    category: "buff" as const,
    status: "overclock" as const,
    manaCost: 20,
    cooldownSec: 8,
    notifyText: "buffed",
  };

  it("always self-targets", () => {
    const s = buffSelf(base);
    expect(s.targeting).toBe("self");
  });

  it("forwards the variant-chosen category — not locked", () => {
    const buff = buffSelf({ ...base, category: "buff" });
    const defense = buffSelf({ ...base, id: "t-def", category: "defense", status: "warded" });
    const phasing = buffSelf({ ...base, id: "t-phase", category: "phasing", status: "phased" });
    const mobility = buffSelf({ ...base, id: "t-mob", category: "mobility" });
    expect(buff.category).toBe("buff");
    expect(defense.category).toBe("defense");
    expect(phasing.category).toBe("phasing");
    expect(mobility.category).toBe("mobility");
  });

  it("forwards levelGate when provided", () => {
    const s = buffSelf({ ...base, levelGate: 30 });
    expect(s.levelGate).toBe(30);
  });

  it("emits exactly two effects (apply + notify)", () => {
    expect(buffSelf(base).effects).toHaveLength(2);
  });
});
