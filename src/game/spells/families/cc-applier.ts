// cc-applier family (CP16) — control-category spells that apply a status
// (rooted / silenced / slowed / confused / etc.) to one or more
// opponents.
//
// Category is locked to "control" because the spell's *mechanical role*
// is "interrupt the opponent's loop". The status category that lands is
// a separate axis: slowed/confused live in the debuff bucket, silenced/
// rooted in cc. Both flow through this family.
//
// Targeting is per-variant — single random or AoE-at-target are both
// natural fits. applyStatus already handles either ResolvedTarget shape.

import { applyStatus, announce } from "../effects/index.js";
import type { StatusId } from "../../status/types.js";
import type { SpellDef, TargetingKey } from "../types.js";

export interface CcApplierVariant {
  id: string;
  display: string;
  status: StatusId;
  manaCost: number;
  cooldownSec: number;
  targeting: TargetingKey;
  /** Announce template; supports {caster} and {target}. */
  flavor: string;
  durationMs?: number;
  levelGate?: number;
}

export function ccApplier(v: CcApplierVariant): SpellDef {
  const opts = v.durationMs ? { durationMs: v.durationMs } : {};
  return {
    id: v.id,
    category: "control",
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
