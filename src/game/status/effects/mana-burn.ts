// mana-burn (dot) — drains the target's mana every tick. Pure DB write;
// no engine command. Designed as the magic-side counterpart to poison.

import { getPlayer, setMana } from "../../../db/repo.js";
import { sayTo } from "../../../armagetron/commands.js";
import { err, warn } from "../../../armagetron/colors.js";
import { log } from "../../../log.js";
import type { StatusDef } from "../types.js";

const DRAIN_PER_TICK = 5;

export const manaBurn: StatusDef = {
  id: "mana-burn",
  category: "dot",
  name: "Mana-burned",
  defaultDurationMs: 6_000,
  dispellable: true,
  stacking: "stack",
  tickEveryMs: 1000,

  onApply(player) {
    sayTo(player, err("Mana burn — your reserves leak."));
  },

  onTick(player) {
    void (async () => {
      const p = await getPlayer(player);
      if (!p) return;
      const next = Math.max(0, p.mana - DRAIN_PER_TICK);
      if (next === p.mana) return;
      await setMana(player, next);
    })().catch((e: unknown) => log.error("mana-burn tick failed", { player, err: String(e) }));
  },

  onExpire(player) {
    sayTo(player, warn("Mana burn fades."));
  },
};
