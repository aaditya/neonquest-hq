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
  // Per-player physics overrides. CP17 probe (2026-05-25) confirmed:
  // codefossa/armagetronad 0.2.9_alpha REJECTS the per-player syntax for
  // every CYCLE_* command with "Input error reading CYCLE_X: invalid
  // format." Only the global `CYCLE_X <value>` form is accepted. These
  // kinds are kept in the union for the eventual rewrite path — every
  // call site is a known no-op until zone-mediation replaces them.
  // See docs/engine-surface.md § "CP17 probe verdicts".
  | { kind: "CYCLE_SPEED_PLAYER"; player: string; value: number }
  | { kind: "CYCLE_RUBBER_PLAYER"; player: string; value: number }
  | { kind: "CYCLE_DELAY_PLAYER"; player: string; value: number }
  | { kind: "CYCLE_BRAKE_PLAYER"; player: string; value: number }
  // Direct player teleport. CP17-verified on 0.2.9_alpha: accepted when a
  // grid exists. Replacement for the dead per-player CYCLE_* primitives —
  // mobility and speed-boost effects (turbo, dash variants) all run through
  // this now. Coordinates are Armagetron grid floats (rounded to ints for
  // command-line cleanliness).
  | { kind: "TELEPORT"; player: string; x: number; y: number }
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
