import { sayTo } from "../../armagetron/commands.js";
import { spell as spellC, info, warn } from "../../armagetron/colors.js";
import { getOrCreatePlayer } from "../../db/repo.js";
import { listSpells } from "../../game/spells/registry.js";

export async function handleSpells(name: string): Promise<void> {
  const p = await getOrCreatePlayer(name);
  const available = listSpells().filter((s) => p.level >= (s.levelGate ?? 0));
  if (available.length === 0) {
    sayTo(name, warn("No spells unlocked yet — gain a level to unlock more."));
    return;
  }
  for (const def of available) {
    sayTo(
      name,
      `${spellC(`/${def.id}`)} ${info(`(${def.manaCost} mana, ${def.cooldownSec}s cd)`)}`,
    );
  }
}
