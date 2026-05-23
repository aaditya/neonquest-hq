// Chat command dispatcher.
// Commands arrive on two paths:
//   * INVALID_COMMAND   — Armagetron's INTERCEPT_UNKNOWN_COMMANDS routes any
//                         "/foo" the engine doesn't recognize to our script.
//   * CHAT              — regular chat lines; we still scan for "/foo" prefix
//                         in case the slash slipped past the intercept.

import { sayTo } from "../armagetron/commands.js";
import { err } from "../armagetron/colors.js";
import { log } from "../log.js";
import { handleHelp } from "./handlers/help.js";
import { handleStats } from "./handlers/stats.js";
import { handleSpells } from "./handlers/spells.js";
import { handleInv } from "./handlers/inv.js";
import { handleDrink } from "./handlers/drink.js";
import { handleCraft } from "./handlers/craft.js";
import { handleTop } from "./handlers/top.js";
import { handleParty } from "./handlers/party.js";
import { handlePartyChat } from "./handlers/partychat.js";
import { handleCast } from "./handlers/cast.js";
import { handleStatus } from "./handlers/status.js";
import { getSpell } from "../game/spells/registry.js";

type Handler = (name: string, args: string[]) => Promise<void> | void;

const handlers: Record<string, Handler> = {
  help: handleHelp,
  stats: handleStats,
  spells: handleSpells,
  inv: handleInv,
  drink: handleDrink,
  craft: handleCraft,
  top: handleTop,
  party: handleParty,
  p: handlePartyChat,
  status: handleStatus,
};

function tokenize(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

async function dispatch(name: string, rawText: string): Promise<void> {
  const text = rawText.startsWith("/") ? rawText.slice(1) : rawText;
  const tokens = tokenize(text);
  if (tokens.length === 0) return;

  const cmd = tokens[0]!.toLowerCase();
  const args = tokens.slice(1);

  // Diagnostic: every command that reaches us gets a single log line. If a
  // player reports "commands aren't working" and no chat-cmd entry appears
  // here, the command isn't reaching the script (config issue, intercept
  // flag, or wrapper crash).
  log.info("chat-cmd", { name, cmd, args });

  // First: explicit handler match.
  const handler = handlers[cmd];
  if (handler) {
    await handler(name, args);
    return;
  }
  // Second: spell name match (e.g. /fireball).
  if (getSpell(cmd)) {
    await handleCast(name, cmd);
    return;
  }
  sayTo(name, err(`Unknown command: /${cmd}. Try /help.`));
}

export async function handleInvalidCommand(name: string, text: string): Promise<void> {
  await dispatch(name, text);
}

export async function handleChat(name: string, text: string): Promise<void> {
  if (!text.startsWith("/")) return; // regular chat — ignore
  await dispatch(name, text);
}
