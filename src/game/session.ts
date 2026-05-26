// Per-player session and presence state.
// Four orthogonal slices, all keyed on the Armagetron auth/user name:
//
//   * active   — human players: connected to the server (whether playing
//                or spectating). Backed by a Player row; only humans get
//                XP / loot / cast access.
//   * bots     — AI players: tracked separately because they have no DB
//                row and shouldn't accrue XP, but they are valid spell
//                targets (random-other, AoE) and they do emit GRIDPOS.
//   * onGrid   — anyone (human or bot) currently alive and on the
//                playfield this round. spells.ts and targeting gate on
//                this; bots-in-onGrid is the whole point of CP10.
//   * positions — last reported (x, y) from PLAYER_GRIDPOS; used by spells
//                that need to avoid the caster's location (e.g. fireball).
//
// onGrid is removed on death and on entering spectator mode; refilled
// on PLAYER_ENTERED_GRID / PLAYER_AI_ENTERED (initial join) and on every
// ROUND_STARTED (everyone respawns at round boundary).

import { getOrCreatePlayer } from "../db/repo.js";
import { sayTo } from "../armagetron/commands.js";
import { brand, info, stat } from "../armagetron/colors.js";
import { removeAll as removeAllStatuses } from "./status/apply.js";
import { clearAll as clearAllImmunities } from "./status/immunity.js";
import { onPosition as lootOnPosition } from "./loot/anchors.js";
import { recordPosition as logPosition, clearForPlayer as clearPositionCounter } from "./position-log/index.js";
import {
  onPosition as zoneOnPosition,
  clearForPlayer as zoneClearForPlayer,
  clearAll as clearAllZones,
} from "./zones/index.js";
import {
  setPosition as setPositionRaw,
  getPosition as getPositionRaw,
  deletePosition,
  type Position,
} from "./positions.js";
import { log } from "../log.js";

export const active = new Set<string>();
export const bots = new Set<string>();
export const onGrid = new Set<string>();

// Re-export so existing imports (`from "../session.js"`) keep working.
// CP18c extracted the underlying store into ./positions.ts to break a
// circular-import cycle through status effects.
export type { Position };
export const getPosition = getPositionRaw;

// Diagnostic: log the first PLAYER_GRIDPOS event we receive per player so we
// can verify the ladderlog flag is actually flowing. Logging every position
// would flood — this is a one-shot tracer.
const firstPositionLogged = new Set<string>();

export function setPosition(name: string, x: number, y: number): void {
  setPositionRaw(name, x, y, Date.now() / 1000);
  if (!firstPositionLogged.has(name)) {
    firstPositionLogged.add(name);
    log.info("first position", { name, x, y });
  }
  // CP6: loot anchors trigger on PLAYER_GRIDPOS proximity. Fire-and-forget;
  // anchors.ts captures errors and reserves the anchor before async work.
  lootOnPosition(name, x, y);
  // CP8: sampled position log. Synchronous push to an in-memory buffer;
  // flush happens on the tick loop or on overflow.
  logPosition(name, x, y);
  // CP18b: process-side zone registry. Tests proximity against any
  // registered zone and fires onEnter / onTick / onExit. Synchronous;
  // callbacks catch their own errors.
  zoneOnPosition(name, x, y);
}

export async function onPlayerEntered(
  name: string,
  ip: string,
  screenName: string,
): Promise<void> {
  active.add(name);
  onGrid.add(name);
  const player = await getOrCreatePlayer(name);
  log.info("player entered", { name, ip, screenName, level: player.level, xp: player.xp });
  sayTo(
    name,
    `${brand("Welcome back.")} ${stat(`Lvl ${player.level}`)}  ${info(`XP ${player.xp}`)}  ${info(`Mana ${player.mana}/${player.manaMax}`)}`,
  );
  sayTo(name, info("/help for commands.  /spells to see what you can cast."));
}

/**
 * Mirror of onPlayerEntered for AI players. Bots get added to `bots` and
 * `onGrid` only — no DB upsert, no welcome chat. This is what makes them
 * eligible spell targets for random-other / AoE targeting.
 */
export function onBotEntered(name: string, screenName: string): void {
  bots.add(name);
  onGrid.add(name);
  log.info("bot entered", { name, screenName });
}

export async function onPlayerLeft(name: string): Promise<void> {
  // PLAYER_LEFT fires for both humans and bots — drop from every slice
  // regardless of which set the name came from.
  active.delete(name);
  bots.delete(name);
  onGrid.delete(name);
  deletePosition(name);
  removeAllStatuses(name);
  clearAllImmunities(name);
  clearPositionCounter(name);
  zoneClearForPlayer(name);
  log.info("player left", { name });
}

export function onPlayerEnteredSpectator(name: string): void {
  // Still active (connected), just no longer on the grid.
  onGrid.delete(name);
  removeAllStatuses(name);
  zoneClearForPlayer(name);
  log.info("player became spectator", { name });
}

export function onDeath(name: string): void {
  onGrid.delete(name);
  removeAllStatuses(name);
  zoneClearForPlayer(name);
}

export function onRoundStarted(): void {
  // The engine wipes its zone set at the round boundary; mirror that in
  // our process-side registry so stale zone state doesn't outlive the
  // round. Loot anchors live in their own module (not this registry) and
  // re-emit themselves on the next tick.
  clearAllZones();
  // Everyone connected respawns at round boundary. We can't distinguish
  // "joined the round" from "spectating this round" without extra events,
  // so we approximate: everyone in active OR bots is back on grid.
  // Spectators who didn't toggle out will re-emit PLAYER_ENTERED_SPECTATOR
  // shortly after and we'll remove them again.
  for (const name of active) onGrid.add(name);
  for (const name of bots) onGrid.add(name);
}
