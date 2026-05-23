// counter — scan active casts in the interrupt window for one matching the
// configured categories, mark it countered, and adjust the counter caster's
// mana to reflect the proportional cost rule.
//
// Roadmap rule: a successful counter charges mana proportional to the
// *incoming* spell (default 0.7×). When no cast was intercepted the counter
// falls back to charging its own manaCost (the player wasted the cast).
// `cast()` has already deducted the base manaCost before this effect runs,
// so this effect issues a delta (refund or extra charge).
//
// The result of the resolution is just side-effects on the active-casts
// store + a mana adjustment + a chat line. Mana adjustment goes through
// the repo so the value persists.

import { setMana } from "../../../db/repo.js";
import { getPlayer } from "../../../db/repo.js";
import { say } from "../../../armagetron/commands.js";
import { info, name as nameC, spell as spellC } from "../../../armagetron/colors.js";
import { log } from "../../../log.js";
import * as active from "../active-casts.js";
import type { ActiveCast, ActiveCastStatus } from "../active-casts.js";
import type { CounterAction, EffectFn } from "../types.js";
import type { SpellCategory } from "../categories.js";

const ACTION_TO_STATUS: Record<CounterAction, Extract<ActiveCastStatus,
  | "countered-negate" | "countered-reflect" | "countered-absorb"
  | "countered-weaken" | "countered-echo"
>> = {
  negate: "countered-negate",
  reflect: "countered-reflect",
  absorb: "countered-absorb",
  weaken: "countered-weaken",
  echo: "countered-echo",
};

const ACTION_VERB: Record<CounterAction, string> = {
  negate: "negates",
  reflect: "reflects",
  absorb: "absorbs",
  weaken: "weakens",
  echo: "echoes",
};

export interface CounterOpts {
  /** Override the spell-def categories (testing / variant counters). */
  categories?: SpellCategory[];
  /** Override the spell-def action. */
  action?: CounterAction;
  /** Override the proportional mana fraction. Default 0.7. */
  manaCostFraction?: number;
}

export const counter =
  (opts: CounterOpts = {}): EffectFn =>
  async (ctx) => {
    if (!ctx.spell) {
      log.warn("counter effect run outside a spell context — ignored");
      return;
    }
    const cfg = ctx.spell.counters;
    const categories = new Set<string>(opts.categories ?? cfg?.categories ?? []);
    if (categories.size === 0) {
      log.warn("counter effect with no categories", { spell: ctx.spell.id });
      return;
    }
    const action = opts.action ?? cfg?.action ?? "negate";
    const fraction = opts.manaCostFraction ?? cfg?.manaCostFraction ?? 0.7;

    const target = active.findInterruptable({
      categories,
      nowMs: Date.now(),
      excludeCaster: ctx.caster,
    }) as ActiveCast | undefined;

    if (!target) {
      // No intercept — the player ate the base cost. Nothing else to do.
      return;
    }

    active.markCountered(target.id, ACTION_TO_STATUS[action], ctx.caster);

    // Proportional mana cost. `cast()` already charged ctx.spell.manaCost;
    // here we shift the caster to (incoming.manaCost × fraction).
    const desired = Math.ceil(target.spell.manaCost * fraction);
    const delta = ctx.spell.manaCost - desired;  // positive → refund; negative → charge more
    if (delta !== 0) {
      const player = await getPlayer(ctx.caster);
      if (player) {
        // Cap at manaMax; never go negative.
        const next = Math.max(0, Math.min(player.manaMax, player.mana + delta));
        await setMana(ctx.caster, next);
      }
    }

    say(info(`${nameC(ctx.caster)} ${ACTION_VERB[action]} ${spellC(target.spell.id)} from ${nameC(target.caster)}!`));
    log.info("counter resolved", {
      counter: ctx.spell.id,
      counterCaster: ctx.caster,
      target: target.spell.id,
      targetCaster: target.caster,
      action,
      manaDelta: delta,
    });
  };
