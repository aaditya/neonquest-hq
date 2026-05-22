// killTarget — directly KILL the resolved single target. For guaranteed-kill
// spells. Skips when the target resolved to none.

import { kill } from "../../../armagetron/commands.js";
import type { EffectFn } from "../types.js";

export const killTarget = (): EffectFn => (ctx) => {
  if (ctx.target.kind === "single") {
    kill(ctx.target.player);
  } else if (ctx.target.kind === "aoe" && ctx.target.players[0]) {
    kill(ctx.target.players[0]);
  }
};
