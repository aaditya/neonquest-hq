import { sayTo } from "../../armagetron/commands.js";
import { err } from "../../armagetron/colors.js";
import { accept, invite, leave } from "../../game/party.js";

export function handleParty(name: string, args: string[]): void {
  const sub = args[0]?.toLowerCase();
  switch (sub) {
    case "invite": {
      const target = args[1];
      if (!target) {
        sayTo(name, err("Usage: /party invite <player>"));
        return;
      }
      invite(name, target);
      return;
    }
    case "accept":
      accept(name);
      return;
    case "leave":
      leave(name);
      return;
    default:
      sayTo(name, err("Usage: /party invite|accept|leave"));
      return;
  }
}
