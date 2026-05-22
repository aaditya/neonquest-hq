// Message effects — substitute {caster} and {target} placeholders, then
// route to either a server-wide broadcast (announce) or just the caster
// (notify). Colors are passed in by the caller; effects stay color-agnostic.

import { say, sayTo } from "../../../armagetron/commands.js";
import { name as nameC } from "../../../armagetron/colors.js";
import type { EffectFn } from "../types.js";

function substitute(template: string, casterName: string, targetName: string | null): string {
  return template
    .replace(/\{caster\}/g, nameC(casterName))
    .replace(/\{target\}/g, targetName ? nameC(targetName) : "");
}

function pickTargetName(target: { kind: string; player?: string; players?: string[] }): string | null {
  if (target.kind === "single" && target.player) return target.player;
  if (target.kind === "aoe" && target.players && target.players[0]) return target.players[0];
  return null;
}

export const announce =
  (template: string): EffectFn =>
  (ctx) => {
    say(substitute(template, ctx.caster, pickTargetName(ctx.target)));
  };

export const notify =
  (template: string): EffectFn =>
  (ctx) => {
    sayTo(ctx.caster, substitute(template, ctx.caster, pickTargetName(ctx.target)));
  };
