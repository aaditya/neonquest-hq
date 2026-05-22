// Tuning constants. Ported from nq-shadow/scripts/config.lua and trimmed to
// the MVP vertical slice (3 spells, 2 potions, 1 recipe). Level gates for
// the three spells are lowered so a fresh player can sample all three within
// the first ~5 kills.

export const XP = {
  PER_KILL: 3,
  PER_ROUND: 1,
  PER_SUICIDE: -1,
  PER_TEAMKILL: -2,
  AWARD_COOLDOWN_SEC: 2,
  LEVEL_DIVISOR: 5, // level = floor(sqrt(xp / 5))
} as const;

export const MANA = {
  BASE_MAX: 100,
  PER_LEVEL: 10,
  REGEN_PER_TICK: 2,
  REGEN_TICK_SEC: 5,
} as const;

// Spell definitions moved to src/game/spells/defs/ as part of the
// component spell system (Phase 1 CP3). Anything that needs a spell list
// should import from src/game/spells/registry.ts instead.

export const DROPS = {
  RED_POTION_ON_KILL_CHANCE: 0.15,
} as const;

export const PARTY = {
  INVITE_EXPIRY_SEC: 30,
  MAX_MEMBERS: 4,
} as const;
