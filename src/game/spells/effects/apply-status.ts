// applyStatus — spell effect that puts a status on the resolved single
// target (or each player in an AoE).

import { apply } from "../../status/apply.js";
import type { StatusId } from "../../status/types.js";
import type { EffectFn } from "../types.js";

export interface ApplyStatusOpts {
  /** Override default duration in milliseconds. */
  durationMs?: number;
  /** Apply to the caster instead of the resolved target. */
  toCaster?: boolean;
}

export const applyStatus =
  (id: StatusId, opts: ApplyStatusOpts = {}): EffectFn =>
  (ctx) => {
    if (opts.toCaster) {
      apply(ctx.caster, id, opts.durationMs);
      return;
    }
    if (ctx.target.kind === "single") {
      apply(ctx.target.player, id, opts.durationMs);
      return;
    }
    if (ctx.target.kind === "aoe") {
      for (const p of ctx.target.players) {
        apply(p, id, opts.durationMs);
      }
    }
  };
