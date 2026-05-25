// heal-self family (CP16) — self-targeted healing via the modifyRubber
// effect. Locked to category "healing" + targeting "self". Variants pick
// the rubber amount, cost, cooldown, and optional level gate.
//
// Note on modifyRubber's scope: the effect sets CYCLE_RUBBER globally
// (not per-caster), so a heal-self cast technically grants all on-grid
// players a brief rubber boost. Matches the original `heal` semantics
// — preserving the existing behaviour rather than changing it inside a
// content sprint. A per-caster rubber primitive is a Phase-3 follow-up.

import { modifyRubber, notify } from "../effects/index.js";
import type { SpellDef } from "../types.js";

export interface HealSelfVariant {
  id: string;
  display: string;
  manaCost: number;
  cooldownSec: number;
  /** Amount passed to CYCLE_RUBBER. Higher = more rubber. */
  rubberAmount: number;
  notifyText: string;
  levelGate?: number;
}

export function healSelf(v: HealSelfVariant): SpellDef {
  return {
    id: v.id,
    category: "healing",
    manaCost: v.manaCost,
    cooldownSec: v.cooldownSec,
    ...(v.levelGate !== undefined ? { levelGate: v.levelGate } : {}),
    targeting: "self",
    effects: [
      modifyRubber(v.rubberAmount),
      notify(v.notifyText),
    ],
    display: v.display,
  };
}
