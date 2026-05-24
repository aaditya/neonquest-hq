// restoreMana — adds mana to the resolved target's pool, capped at manaMax.
// Operates on single-target contexts (consumables, mana-restore spells).
//
// `value` is the flat amount to restore. Items can express fractional
// restores by passing a level- or quality-derived number through the
// factory (the closure captures it at instantiation time).

import { getPlayer, setMana } from "../../../db/repo.js";
import { sayTo } from "../../../armagetron/commands.js";
import { ok } from "../../../armagetron/colors.js";
import { log } from "../../../log.js";
import type { EffectFn } from "../types.js";

export interface RestoreManaOpts {
  /** Apply to the caster instead of the resolved target. Used by drain
   *  spells (target is the enemy; caster gains the mana). */
  toCaster?: boolean;
}

export const restoreMana =
  (value: number, opts: RestoreManaOpts = {}): EffectFn =>
  async (ctx) => {
    const recipient = opts.toCaster
      ? ctx.caster
      : ctx.target.kind === "single"
        ? ctx.target.player
        : ctx.caster;
    try {
      const p = await getPlayer(recipient);
      if (!p) return;
      const next = Math.min(p.manaMax, p.mana + value);
      if (next === p.mana) return;
      await setMana(recipient, next);
      sayTo(recipient, ok(`Mana ${next}/${p.manaMax}.`));
    } catch (e: unknown) {
      log.error("restoreMana failed", { recipient, err: String(e) });
    }
  };
