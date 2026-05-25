// Parses one ladderlog line into a typed Event.
// Source-of-truth event formats: nq-shadow/scripts/rpg_core.lua dispatch table.
// Unknown lines come back as { kind: "UNKNOWN", raw } so we can log + ignore.

import type { Event } from "./types.js";

const IP_RE = /\d+\.\d+\.\d+\.\d+/;

export function parseLine(rawLine: string): Event | null {
  const line = rawLine.replace(/\r$/, "").trim();
  if (line === "") return null;

  const firstSpace = line.indexOf(" ");
  const event = firstSpace === -1 ? line : line.slice(0, firstSpace);
  const rest = firstSpace === -1 ? "" : line.slice(firstSpace + 1);

  switch (event) {
    case "PLAYER_ENTERED_GRID": {
      // PLAYER_ENTERED_GRID <name> <ip> <screen_name with possible spaces>
      const m = rest.match(/^(\S+)\s+(\S+)\s+(.+)$/);
      if (!m) return { kind: "UNKNOWN", raw: line };
      return { kind: "PLAYER_ENTERED_GRID", name: m[1]!, ip: m[2]!, screenName: m[3]! };
    }
    case "PLAYER_AI_ENTERED": {
      // PLAYER_AI_ENTERED <name> <screen_name with possible spaces>
      // Bots have no IP — that's the only structural difference from humans.
      const m = rest.match(/^(\S+)\s+(.+)$/);
      if (!m) return { kind: "UNKNOWN", raw: line };
      return { kind: "PLAYER_AI_ENTERED", name: m[1]!, screenName: m[2]! };
    }
    case "PLAYER_LEFT": {
      const name = rest.split(/\s+/, 1)[0];
      if (!name) return { kind: "UNKNOWN", raw: line };
      return { kind: "PLAYER_LEFT", name };
    }
    case "PLAYER_ENTERED_SPECTATOR": {
      const name = rest.split(/\s+/, 1)[0];
      if (!name) return { kind: "UNKNOWN", raw: line };
      return { kind: "PLAYER_ENTERED_SPECTATOR", name };
    }
    case "PLAYER_RENAMED": {
      const m = rest.match(/^(\S+)\s+(\S+)/);
      if (!m) return { kind: "UNKNOWN", raw: line };
      return { kind: "PLAYER_RENAMED", oldName: m[1]!, newName: m[2]! };
    }
    case "PLAYER_GRIDPOS": {
      // PLAYER_GRIDPOS <name> <x> <y> [xdir ydir speed ...]
      const parts = rest.split(/\s+/);
      if (parts.length < 3) return { kind: "UNKNOWN", raw: line };
      const [pname, xs, ys] = parts;
      const x = Number(xs);
      const y = Number(ys);
      if (!pname || Number.isNaN(x) || Number.isNaN(y)) {
        return { kind: "UNKNOWN", raw: line };
      }
      return { kind: "PLAYER_GRIDPOS", name: pname, x, y };
    }
    case "DEATH_FRAG":
    case "DEATH_TEAMKILL": {
      const m = rest.match(/^(\S+)\s+(\S+)/);
      if (!m) return { kind: "UNKNOWN", raw: line };
      return event === "DEATH_FRAG"
        ? { kind: "DEATH_FRAG", prey: m[1]!, predator: m[2]! }
        : { kind: "DEATH_TEAMKILL", prey: m[1]!, predator: m[2]! };
    }
    case "DEATH_SUICIDE": {
      const name = rest.split(/\s+/, 1)[0];
      if (!name) return { kind: "UNKNOWN", raw: line };
      return { kind: "DEATH_SUICIDE", name };
    }
    case "ROUND_STARTED":
      return { kind: "ROUND_STARTED" };
    case "ROUND_ENDED":
      return { kind: "ROUND_ENDED" };
    case "GAME_END":
      return { kind: "GAME_END" };
    case "CHAT": {
      // CHAT <player> <message...>
      const m = rest.match(/^(\S+)\s+(.+)$/);
      if (!m) return { kind: "UNKNOWN", raw: line };
      return { kind: "CHAT", name: m[1]!, text: m[2]! };
    }
    case "INVALID_COMMAND": {
      // Engine format (verified against 0.2.9_alpha probe + wiki):
      //   INVALID_COMMAND <cmd> <name> <ip> <access_level> [<args>...]
      // The cmd is a single token (e.g. `/craft`); arguments are appended
      // after the access level, not embedded in the cmd. We rejoin them
      // into `text` so chat/router.ts can tokenize as one string.
      const re = new RegExp(
        `^(\\S+)\\s+(\\S+)\\s+(${IP_RE.source})\\s+(\\d+)(?:\\s+(.+))?$`,
      );
      const m = rest.match(re);
      if (!m) return { kind: "UNKNOWN", raw: line };
      const cmd = m[1]!;
      const args = m[5] ?? "";
      return {
        kind: "INVALID_COMMAND",
        text: args ? `${cmd} ${args}` : cmd,
        name: m[2]!,
        ip: m[3]!,
        accessLevel: Number(m[4]!),
      };
    }
    default:
      return { kind: "UNKNOWN", raw: line };
  }
}
