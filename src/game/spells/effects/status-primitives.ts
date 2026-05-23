// Counter primitives — spell effects that read/write the status layer.
//
// Each takes a ResolvedTarget via ctx and operates on the target's status
// state. For AoE targets, the primitives apply to each player in
// `target.players`. For self-targeting, the caster is the target.

import { cleanseAll, remove } from "../../status/apply.js";
import { setImmune } from "../../status/immunity.js";
import { listFor } from "../../status/state.js";
import { getStatusDef } from "../../status/registry.js";
import type { StatusCategory } from "../../status/categories.js";
import type { StatusId } from "../../status/types.js";
import type { EffectFn, ResolvedTarget } from "../types.js";

function targetsOf(target: ResolvedTarget, fallback: string): string[] {
  if (target.kind === "single") return [target.player];
  if (target.kind === "aoe") return target.players.length ? target.players : [fallback];
  return [fallback];
}

/**
 * Remove every dispellable status on the target, optionally restricted to
 * one category. Hexes (doom, marked) survive — they're not dispellable.
 */
export const cleanse =
  (category?: StatusCategory): EffectFn =>
  (ctx) => {
    for (const p of targetsOf(ctx.target, ctx.caster)) {
      cleanseAll(p, category);
    }
  };

/**
 * Remove ONE random dispellable debuff (cc + debuff category) on the
 * target. Random pick across the set; sample size is small enough that
 * `Math.random` is fine.
 */
export const dispel = (): EffectFn => (ctx) => {
  for (const p of targetsOf(ctx.target, ctx.caster)) {
    const candidates: StatusId[] = [];
    for (const s of listFor(p)) {
      const def = getStatusDef(s.id);
      if (!def?.dispellable) continue;
      if (def.category !== "cc" && def.category !== "debuff") continue;
      candidates.push(s.id);
    }
    if (candidates.length === 0) continue;
    const pick = candidates[Math.floor(Math.random() * candidates.length)]!;
    remove(p, pick);
  }
};

/** Remove all dispellable statuses in a given category. */
export const purify =
  (category: StatusCategory): EffectFn =>
  (ctx) => {
    for (const p of targetsOf(ctx.target, ctx.caster)) {
      cleanseAll(p, category);
    }
  };

/** Targeted removal — e.g. antidote → "poison". */
export const removeStatus =
  (id: StatusId): EffectFn =>
  (ctx) => {
    for (const p of targetsOf(ctx.target, ctx.caster)) {
      remove(p, id);
    }
  };

/** Block new statuses of `category` from landing on the target for `ms`. */
export const applyImmunity =
  (category: StatusCategory, ms: number): EffectFn =>
  (ctx) => {
    for (const p of targetsOf(ctx.target, ctx.caster)) {
      setImmune(p, category, ms);
    }
  };
