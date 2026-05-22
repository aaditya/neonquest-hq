import { cast } from "../../game/spells.js";

export async function handleCast(name: string, spellKey: string): Promise<void> {
  await cast(name, spellKey);
}
