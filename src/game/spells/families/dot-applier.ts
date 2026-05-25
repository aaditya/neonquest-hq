// dot-applier family — parametric debuff spells that apply a single dot
// status (poison / bleed / mana-burn) to a chosen target.
//
// Variants tune which status, the cost/cooldown, targeting (single random
// opponent vs. AoE), and an optional duration override + level gate. The
// underlying applyStatus primitive already handles both single and AoE
// targets, so the family stays trivial.

import { applyStatus, announce } from "../effects/index.js";
import type { StatusId } from "../../status/types.js";
import type { SpellDef, TargetingKey } from "../types.js";

/** Allowed dot status ids for this family. Keeps the catalog honest if new
 *  statuses are added later but shouldn't compose into this template. */
export type DotStatusId = Extract<StatusId, "poison" | "bleed" | "mana-burn">;

export interface DotApplierVariant {
  id: string;
  display: string;
  status: DotStatusId;
  manaCost: number;
  cooldownSec: number;
  /** Targeting strategy. Single random or AoE-at-target are the natural
   *  picks; the family doesn't gate the choice. */
  targeting: TargetingKey;
  /** Announce template; supports {caster} and {target}. */
  flavor: string;
  /** Optional duration override (ms). If absent, the status def's default
   *  duration applies. */
  durationMs?: number;
  levelGate?: number;
}

export function dotApplier(v: DotApplierVariant): SpellDef {
  const opts = v.durationMs ? { durationMs: v.durationMs } : {};
  return {
    id: v.id,
    category: "debuff",
    manaCost: v.manaCost,
    cooldownSec: v.cooldownSec,
    ...(v.levelGate !== undefined ? { levelGate: v.levelGate } : {}),
    targeting: v.targeting,
    effects: [
      applyStatus(v.status, opts),
      announce(v.flavor),
    ],
    display: v.display,
  };
}
