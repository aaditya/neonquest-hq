// Wire-level types for the Armagetron ladderlog stream and console protocol.
// Event formats verified against nq-shadow/scripts/rpg_core.lua.

export type Event =
  | { kind: "PLAYER_ENTERED_GRID"; name: string; ip: string; screenName: string }
  | { kind: "PLAYER_AI_ENTERED"; name: string; screenName: string }
  | { kind: "PLAYER_ENTERED_SPECTATOR"; name: string }
  | { kind: "PLAYER_LEFT"; name: string }
  | { kind: "PLAYER_RENAMED"; oldName: string; newName: string }
  | { kind: "PLAYER_GRIDPOS"; name: string; x: number; y: number }
  | { kind: "DEATH_FRAG"; prey: string; predator: string }
  | { kind: "DEATH_SUICIDE"; name: string }
  | { kind: "DEATH_TEAMKILL"; prey: string; predator: string }
  | { kind: "ROUND_STARTED" }
  | { kind: "ROUND_ENDED" }
  | { kind: "GAME_END" }
  | { kind: "CHAT"; name: string; text: string }
  | { kind: "INVALID_COMMAND"; name: string; ip: string; accessLevel: number; text: string }
  | { kind: "UNKNOWN"; raw: string };

export type ZoneKind = "death" | "win" | "ball" | "target" | "fortress" | "teleport";

export type Command =
  | { kind: "SAY"; message: string }
  | { kind: "SAY_TO"; player: string; message: string }
  // Broadcasts to all players' consoles. Unlike SAY, has no "Admin:" prefix.
  | { kind: "CONSOLE_MESSAGE"; message: string }
  // Targets a specific player by auth/user name (lowercase, no @authority).
  // Falls back to CONSOLE_MESSAGE-style broadcast on older Armagetron builds.
  | { kind: "PLAYER_MESSAGE"; player: string; message: string }
  // Brief centered overlay on all players' screens.
  | { kind: "CENTER_MESSAGE"; message: string }
  | { kind: "KILL"; player: string }
  | { kind: "INCLUDE"; path: string }
  | { kind: "CYCLE_SPEED"; value: number }
  | { kind: "CYCLE_RUBBER"; value: number }
  // Per-player physics overrides. Syntax is speculative — Armagetron's
  // documented `<COMMAND> <player> <value>` pattern (verified for KILL) is
  // assumed. If the engine rejects these we'll see "Command FOO unknown" in
  // docker logs and switch to zone-mediated effects.
  | { kind: "CYCLE_SPEED_PLAYER"; player: string; value: number }
  | { kind: "CYCLE_RUBBER_PLAYER"; player: string; value: number }
  | { kind: "CYCLE_DELAY_PLAYER"; player: string; value: number }
  // Per-player brake override. Negative values flip brake polarity so the
  // brake button accelerates instead of decelerates — that's the engine
  // behaviour `/turbo` relies on.
  | { kind: "CYCLE_BRAKE_PLAYER"; player: string; value: number }
  | { kind: "RAW"; line: string }
  | {
      kind: "SPAWN_ZONE";
      zoneKind: ZoneKind;
      x: number;
      y: number;
      radius: number;
      growth: number;
      xdir: number;
      ydir: number;
      bounce: boolean;
      r: number;
      g: number;
      b: number;
      targetSize?: number;
      penetrates: boolean;
    };
