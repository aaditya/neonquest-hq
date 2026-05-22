// XP awards and level progression.
// Curve matches nq-shadow: level = floor(sqrt(xp / 5)). No hard cap.

import { awardXp } from "../db/repo.js";
import { say, sayTo } from "../armagetron/commands.js";
import { ok, warn, name as nameC } from "../armagetron/colors.js";
import { XP } from "../config.js";
import { active, onDeath } from "./session.js";
import { rollKillDrop } from "./inventory.js";
import { log } from "../log.js";

// Anti-farm cooldown: a single player can't gain positive XP more often
// than every XP.AWARD_COOLDOWN_SEC seconds.
const lastAward = new Map<string, number>();

// Names that participated in the current round (for ROUND_ENDED XP).
const roundParticipants = new Set<string>();

function rateLimited(name: string): boolean {
  const now = Date.now() / 1000;
  const last = lastAward.get(name) ?? 0;
  if (now - last < XP.AWARD_COOLDOWN_SEC) return true;
  lastAward.set(name, now);
  return false;
}

async function award(name: string, delta: number, reason: Parameters<typeof awardXp>[2]): Promise<void> {
  // Bots and AI players never fire PLAYER_ENTERED_GRID, so they're absent
  // from `active` and have no Player row. Skip silently — awardXp would
  // throw NotFoundError from findUniqueOrThrow otherwise.
  if (!active.has(name)) {
    log.debug("xp award skipped (not active)", { name, delta, reason });
    return;
  }
  if (delta > 0 && rateLimited(name)) {
    log.debug("xp award rate-limited", { name, delta, reason });
    return;
  }
  const { oldLevel, newLevel } = await awardXp(name, delta, reason);
  if (newLevel > oldLevel) {
    say(`${nameC(name)} ${ok(`reached level ${newLevel}!`)}`);
  } else if (newLevel < oldLevel) {
    sayTo(name, warn(`You lost a level. Now level ${newLevel}.`));
  }
}

export async function onKill(predator: string, prey: string): Promise<void> {
  roundParticipants.add(predator);
  roundParticipants.add(prey);
  onDeath(prey);
  await award(predator, XP.PER_KILL, "KILL");
  await rollKillDrop(predator);
}

export async function onSuicide(name: string): Promise<void> {
  roundParticipants.add(name);
  onDeath(name);
  await award(name, XP.PER_SUICIDE, "SUICIDE");
}

export async function onTeamkill(predator: string, prey: string): Promise<void> {
  roundParticipants.add(predator);
  roundParticipants.add(prey);
  onDeath(prey);
  await award(predator, XP.PER_TEAMKILL, "TEAMKILL");
}

export async function onRoundEnded(): Promise<void> {
  const names = [...roundParticipants].filter((n) => active.has(n));
  roundParticipants.clear();
  for (const name of names) {
    await award(name, XP.PER_ROUND, "ROUND_END");
  }
}
