// Serializes a typed Command to a single stdout line for Armagetron.
// Lines go through the priority queue (src/armagetron/queue.ts) which is now
// the ONE legitimate consumer of stdout in the codebase. This file is queue
// bookkeeping + line formatting; no stdout writes happen here.

import type { Command } from "./types.js";
import { enqueue, Priority } from "./queue.js";

export interface EmitOpts {
  /** Force CRITICAL priority — bypasses the queue and flushes immediately. */
  critical?: boolean;
  /** Override the default priority derived from the Command kind. */
  priority?: Priority;
}

function priorityFor(cmd: Command): Priority {
  switch (cmd.kind) {
    case "KILL":
    case "SPAWN_ZONE":
    case "CYCLE_SPEED":
    case "CYCLE_RUBBER":
    case "CYCLE_SPEED_PLAYER":
    case "CYCLE_RUBBER_PLAYER":
    case "CYCLE_DELAY_PLAYER":
    case "CYCLE_BRAKE_PLAYER":
    case "TELEPORT":
    case "INCLUDE":
      return Priority.Gameplay;
    case "SAY":
    case "SAY_TO":
    case "CONSOLE_MESSAGE":
    case "PLAYER_MESSAGE":
    case "RAW":
      return Priority.Ui;
    case "CENTER_MESSAGE":
      return Priority.Fx;
  }
}

function emitLine(line: string, priority: Priority): void {
  enqueue(line, priority);
}

function escapeMessage(msg: string): string {
  // Newlines would split into multiple console commands; carriage returns
  // similarly. Squash them to spaces.
  return msg.replace(/[\r\n]+/g, " ");
}

export function emit(cmd: Command, opts: EmitOpts = {}): void {
  const priority: Priority = opts.critical
    ? Priority.Critical
    : opts.priority ?? priorityFor(cmd);
  switch (cmd.kind) {
    case "SAY":
      emitLine(`SAY ${escapeMessage(cmd.message)}`, priority);
      return;
    case "SAY_TO":
      emitLine(`SAY [${cmd.player}] ${escapeMessage(cmd.message)}`, priority);
      return;
    case "CONSOLE_MESSAGE":
      emitLine(`CONSOLE_MESSAGE ${escapeMessage(cmd.message)}`, priority);
      return;
    case "PLAYER_MESSAGE":
      emitLine(`PLAYER_MESSAGE ${cmd.player} ${escapeMessage(cmd.message)}`, priority);
      return;
    case "CENTER_MESSAGE":
      emitLine(`CENTER_MESSAGE ${escapeMessage(cmd.message)}`, priority);
      return;
    case "KILL":
      emitLine(`KILL ${cmd.player}`, priority);
      return;
    case "INCLUDE":
      emitLine(`INCLUDE ${cmd.path}`, priority);
      return;
    case "CYCLE_SPEED":
      emitLine(`CYCLE_SPEED ${cmd.value}`, priority);
      return;
    case "CYCLE_RUBBER":
      emitLine(`CYCLE_RUBBER ${cmd.value}`, priority);
      return;
    // CP17: all four per-player CYCLE_* serializations emit lines that the
    // engine rejects with "Input error reading CYCLE_X: invalid format."
    // The lines still go through the queue (the engine just no-ops them)
    // so existing code keeps compiling; the real fix is zone-mediated
    // effects (CP18+). See docs/engine-surface.md.
    case "CYCLE_SPEED_PLAYER":
      emitLine(`CYCLE_SPEED ${cmd.player} ${cmd.value}`, priority);
      return;
    case "CYCLE_RUBBER_PLAYER":
      emitLine(`CYCLE_RUBBER ${cmd.player} ${cmd.value}`, priority);
      return;
    case "CYCLE_DELAY_PLAYER":
      emitLine(`CYCLE_DELAY ${cmd.player} ${cmd.value}`, priority);
      return;
    case "CYCLE_BRAKE_PLAYER":
      emitLine(`CYCLE_BRAKE ${cmd.player} ${cmd.value}`, priority);
      return;
    case "TELEPORT":
      // CP17-verified syntax: `TELEPORT <player> <x> <y>`. Requires an
      // active grid; outside a round the engine reports
      // "Must be called while a grid exists!" and no-ops.
      emitLine(`TELEPORT ${cmd.player} ${cmd.x} ${cmd.y}`, priority);
      return;
    case "SPAWN_ZONE": {
      const target = cmd.targetSize ?? cmd.radius;
      emitLine(
        [
          "SPAWN_ZONE",
          cmd.zoneKind,
          cmd.x,
          cmd.y,
          cmd.radius,
          cmd.growth,
          cmd.xdir,
          cmd.ydir,
          cmd.bounce ? "true" : "false",
          cmd.r,
          cmd.g,
          cmd.b,
          target,
          cmd.penetrates ? "true" : "false",
        ].join(" "),
        priority,
      );
      return;
    }
    case "RAW":
      emitLine(cmd.line, priority);
      return;
  }
}

// Convenience helpers used by game/* modules.
//
// Both broadcasts and per-player messages go through CONSOLE_MESSAGE — it
// has no "Admin:" prefix and is reliably supported across Armagetron 0.2.8+
// builds. Per-player messages get a bracketed name prefix so the recipient
// can see at a glance which line was directed at them (the message is still
// visible to everyone on the server; true private whispers would need a
// version-dependent PLAYER_MESSAGE / SEND_MESSAGE which we can layer on
// later once we've confirmed which command this server accepts).
export const say = (message: string) => emit({ kind: "CONSOLE_MESSAGE", message });
export const sayTo = (player: string, message: string) =>
  emit({ kind: "CONSOLE_MESSAGE", message: `[${player}] ${message}` });
export const center = (message: string) => emit({ kind: "CENTER_MESSAGE", message });
export const kill = (player: string) => emit({ kind: "KILL", player });
export const include = (path: string) => emit({ kind: "INCLUDE", path });

export interface DeathZoneOpts {
  /** Velocity x-component (Armagetron units/sec). Default 0 (stationary). */
  xdir?: number;
  /** Velocity y-component (Armagetron units/sec). Default 0 (stationary). */
  ydir?: number;
  /** Per-second radius change. Negative shrinks. Default -0.3. */
  growth?: number;
}

export function spawnDeathZone(
  x: number,
  y: number,
  radius: number,
  opts: DeathZoneOpts = {},
): void {
  emit({
    kind: "SPAWN_ZONE",
    zoneKind: "death",
    x,
    y,
    radius,
    growth: opts.growth ?? -0.3,
    xdir: opts.xdir ?? 0,
    ydir: opts.ydir ?? 0,
    bounce: false,
    r: 15,
    g: 5,
    b: 0,
    penetrates: false,
  });
}
