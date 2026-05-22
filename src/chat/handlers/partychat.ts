import { sayTo } from "../../armagetron/commands.js";
import { err } from "../../armagetron/colors.js";
import { broadcast } from "../../game/party.js";

export function handlePartyChat(name: string, args: string[]): void {
  const message = args.join(" ").trim();
  if (!message) {
    sayTo(name, err("Usage: /p <message>"));
    return;
  }
  broadcast(name, message);
}
