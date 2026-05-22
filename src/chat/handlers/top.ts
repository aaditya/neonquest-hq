import { sayTo } from "../../armagetron/commands.js";
import { brand, info, stat, name as nameC } from "../../armagetron/colors.js";
import { topByXp } from "../../db/repo.js";

export async function handleTop(name: string): Promise<void> {
  const rows = await topByXp(10);
  if (rows.length === 0) {
    sayTo(name, info("Leaderboard is empty."));
    return;
  }
  sayTo(name, brand("Top players by XP"));
  rows.forEach((r, i) => {
    sayTo(name, `${stat(`${i + 1}.`)} ${nameC(r.authName)}  ${info(`lvl ${r.level}  xp ${r.xp}`)}`);
  });
}
