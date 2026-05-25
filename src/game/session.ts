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
import { clearAllTurbos } from "./spells/defs/turbo.js";
import { onPosition as lootOnPosition } from "./loot/anchors.js";
import { recordPosition as logPosition, clearForPlayer as clearPositionCounter } from "./position-log/index.js";
import { log } from "../log.js";

export const active = new Set<string>();
export const bots = new Set<string>();
export const onGrid = new Set<string>();

export interface Position {
  x: number;
  y: number;
  t: number; // seconds since epoch
}
const positionMap = new Map<string, Position>();

// Diagnostic: log the first PLAYER_GRIDPOS event we receive per player so we
// can verify the ladderlog flag is actually flowing. Logging every position
// would flood — this is a one-shot tracer.
const firstPositionLogged = new Set<string>();

export function setPosition(name: string, x: number, y: number): void {
  positionMap.set(name, { x, y, t: Date.now() / 1000 });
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
}

export function getPosition(name: string): Position | undefined {
  return positionMap.get(name);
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
  positionMap.delete(name);
  removeAllStatuses(name);
  clearAllImmunities(name);
  clearPositionCounter(name);
  log.info("player left", { name });
}

export function onPlayerEnteredSpectator(name: string): void {
  // Still active (connected), just no longer on the grid.
  onGrid.delete(name);
  removeAllStatuses(name);
  log.info("player became spectator", { name });
}

export function onDeath(name: string): void {
  onGrid.delete(name);
  removeAllStatuses(name);
}

export function onRoundStarted(): void {
  // Per-player physics overrides (e.g. /turbo's brake flip) don't get reset
  // by the global freestyle.sty re-INCLUDE, so each registered effect type
  // is responsible for clearing its own state at round boundaries.
  clearAllTurbos();
  // Everyone connected respawns at round boundary. We can't distinguish
  // "joined the round" from "spectating this round" without extra events,
  // so we approximate: everyone in active OR bots is back on grid.
  // Spectators who didn't toggle out will re-emit PLAYER_ENTERED_SPECTATOR
  // shortly after and we'll remove them again.
  for (const name of active) onGrid.add(name);
  for (const name of bots) onGrid.add(name);
}
