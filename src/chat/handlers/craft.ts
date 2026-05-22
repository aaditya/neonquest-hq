import { craft } from "../../game/crafting.js";

export async function handleCraft(name: string, args: string[]): Promise<void> {
  await craft(name, args);
}
