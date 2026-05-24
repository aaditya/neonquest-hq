// Per-player session and presence state.
// Three orthogonal slices, all keyed on the Armagetron auth/user name:
//
//   * active   — connected to the server (whether playing or spectating)
//   * onGrid   — currently alive and on the playfield this round
//   * positions — last reported (x, y) from PLAYER_GRIDPOS; used by spells
//                 that need to avoid the caster's location (e.g. fireball)
//
// onGrid is what spells.ts gates on. It's removed on death and on entering
// spectator mode; refilled on PLAYER_ENTERED_GRID (initial join) and on
// every ROUND_STARTED (everyone respawns at round boundary).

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

export async function onPlayerLeft(name: string): Promise<void> {
  active.delete(name);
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
  // so we approximate: everyone in active is back on grid. Spectators who
  // didn't toggle out will re-emit PLAYER_ENTERED_SPECTATOR shortly after
  // and we'll remove them again.
  for (const name of active) onGrid.add(name);
}
