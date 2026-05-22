import { sayTo } from "../../armagetron/commands.js";
import { stat, info } from "../../armagetron/colors.js";
import { getOrCreatePlayer } from "../../db/repo.js";

export async function handleStats(name: string): Promise<void> {
  const p = await getOrCreatePlayer(name);
  sayTo(
    name,
    `${stat(`Lvl ${p.level}`)}  ${info(`XP ${p.xp}`)}  ${info(`Mana ${p.mana}/${p.manaMax}`)}`,
  );
}
