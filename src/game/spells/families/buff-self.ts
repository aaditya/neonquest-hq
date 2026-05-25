// buff-self family — parametric self-targeted spells that apply a single
// status to the caster. The status category varies (overclock → buff,
// warded → defense, phased → phasing), so the family takes `category` as
// a per-variant param; it doesn't lock to one bucket.
//
// All variants use `targeting: "self"`. The targeting layer resolves that
// to a single-target ResolvedTarget with the caster as the player, so
// applyStatus lands on the caster without needing { toCaster: true }.

import { applyStatus, notify } from "../effects/index.js";
import type { StatusId } from "../../status/types.js";
import type { SpellCategory } from "../categories.js";
import type { SpellDef } from "../types.js";

export interface BuffSelfVariant {
  id: string;
  display: string;
  /** SpellDef category — the variant chooses, since "warded" is defense
   *  but "overclock" is buff and "phased" is phasing. */
  category: SpellCategory;
  status: StatusId;
  manaCost: number;
  cooldownSec: number;
  /** Optional duration override (ms). Falls back to the StatusDef default. */
  durationMs?: number;
  /** Inline notify text shown only to the caster. */
  notifyText: string;
  levelGate?: number;
}

export function buffSelf(v: BuffSelfVariant): SpellDef {
  const opts = v.durationMs ? { durationMs: v.durationMs } : {};
  return {
    id: v.id,
    category: v.category,
    manaCost: v.manaCost,
    cooldownSec: v.cooldownSec,
    ...(v.levelGate !== undefined ? { levelGate: v.levelGate } : {}),
    targeting: "self",
    effects: [
      applyStatus(v.status, opts),
      notify(v.notifyText),
    ],
    display: v.display,
  };
}
