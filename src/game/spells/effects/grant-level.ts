// grantLevelXp — awards XP equal to one level's worth at the recipient's
// current level. Used by the rainbow potion (CP6 loot drop).
//
// Delta is `xpForLevel(L+1) - xpForLevel(L) = (2L+1) * 5`. Whether this
// actually causes a level-up depends on how far through the current level
// the recipient already is; we don't force a level-up — that would make
// the potion's value vary wildly with timing rather than with level.

import { awardXp, getPlayer } from "../../../db/repo.js";
import { say, sayTo } from "../../../armagetron/commands.js";
import { ok, name as nameC } from "../../../armagetron/colors.js";
import { xpForLevel } from "../../level-math.js";
import { log } from "../../../log.js";
import type { EffectFn } from "../types.js";

export const grantLevelXp =
  (): EffectFn =>
  async (ctx) => {
    const recipient = ctx.target.kind === "single" ? ctx.target.player : ctx.caster;
    try {
      const p = await getPlayer(recipient);
      if (!p) return;
      const delta = xpForLevel(p.level + 1) - xpForLevel(p.level);
      const { oldLevel, newLevel } = await awardXp(recipient, delta, "POTION_RAINBOW");
      sayTo(recipient, ok(`+${delta} XP (one level at L${oldLevel}).`));
      if (newLevel > oldLevel) {
        say(`${nameC(recipient)} ${ok(`reached level ${newLevel}!`)}`);
      }
    } catch (e: unknown) {
      log.error("grantLevelXp failed", { recipient, err: String(e) });
    }
  };
