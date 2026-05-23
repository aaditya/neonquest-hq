import { sayTo } from "../../armagetron/commands.js";
import { brand, info } from "../../armagetron/colors.js";

export function handleHelp(name: string): void {
  sayTo(name, brand("NeonQuest commands"));
  sayTo(name, info("/stats /spells /status /inv /drink <potion> /craft <ing> ..."));
  sayTo(name, info("/top  /party invite|accept|leave <name>  /p <msg>"));
  sayTo(name, info("Cast a spell with /<spell> (e.g. /fireball)."));
}
