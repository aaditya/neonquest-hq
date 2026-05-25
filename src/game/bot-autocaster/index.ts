// Bot autocaster (CP13). Bots are valid spell targets since CP10 but
// can't *cast*. This module makes them initiators too: a periodic ticker
// walks the `bots` slice, rolls a per-bot chance, and on hit picks a
// random allowlisted spell and pushes it through `castAsBot` (which
// bypasses the player/mana lookup but still feeds the cast/counter
// pipeline normally — humans can ward / reflect / interrupt a bot cast).
//
// Why curated allowlist instead of "any spell": keeps bot behaviour
// predictable for testing and avoids surprises (counter spells need a
// reactive caller, AoE-at-target with no other player wastes a cast, etc.).
//
// Why no per-bot strategy: this is "make multiplayer test runs lively",
// not "real AI". Random allowlist pick + cooldown gating is enough to
// trigger every interesting code path (cast window visible to humans,
// counters from humans land on bot casts, status engine sees bot casters
// in its target sets).
//
// Config via env:
//   BOT_AUTOCAST_ENABLED      "1" | "0"   default "1"
//   BOT_AUTOCAST_INTERVAL_MS  positive int default 5000
//   BOT_AUTOCAST_CHANCE       0..1        default 0.3
//   BOT_AUTOCAST_LEVEL        positive int default 100 (cast time ≈ 2.7s)

import { bots } from "../session.js";
import { castAsBot } from "../spells/cast.js";
import { register } from "../../runtime/tick.js";
import { log } from "../../log.js";

interface Config {
  enabled: boolean;
  intervalMs: number;
  chance: number;
  level: number;
}

const DEFAULTS: Config = {
  enabled: true,
  intervalMs: 5000,
  chance: 0.3,
  level: 100,
};

let config: Config = { ...DEFAULTS };

function readNumberEnv(name: string, fallback: number, parser = Number): number {
  const v = parser(process.env[name]);
  return Number.isFinite(v) ? v : fallback;
}

function loadConfigFromEnv(): void {
  config = {
    enabled: process.env["BOT_AUTOCAST_ENABLED"] !== "0",
    intervalMs: Math.max(100, readNumberEnv("BOT_AUTOCAST_INTERVAL_MS", DEFAULTS.intervalMs)),
    chance: Math.min(1, Math.max(0, readNumberEnv("BOT_AUTOCAST_CHANCE", DEFAULTS.chance))),
    level: Math.max(1, readNumberEnv("BOT_AUTOCAST_LEVEL", DEFAULTS.level)),
  };
}
loadConfigFromEnv();

/**
 * Bot-castable spells. Curated subset of the catalog. Excludes:
 *
 *   * Counter spells (need a target cast in flight — bots have no
 *     situational awareness).
 *   * High-cost late-game gated spells (level-gate would reject them
 *     anyway at the default bot level 100, and they'd flood visuals).
 *
 * Includes the projectile family seeds, common dots, single-target CC,
 * and self-buffs — enough variety to exercise the cast/counter pipeline
 * from a bot's side and to make multiplayer test runs visually lively.
 */
const BOT_SPELLS = [
  // projectile
  "dart", "bolt", "shard",
  // dot-applier
  "hex-of-decay", "mana-blight",
  // control
  "snare",
  // buff-self
  "dash", "iron-skin", "bulwark",
] as const;

/** Roll source — swappable for deterministic tests. */
let randomFn: () => number = Math.random;

export function _setRandom(fn: () => number): void {
  randomFn = fn;
}

export function _resetRandom(): void {
  randomFn = Math.random;
}

/**
 * One tick of the autocaster — walk every bot in session.bots, roll the
 * chance, and fire one cast per winner.
 *
 * Exported so tests can drive it without standing up the tick loop.
 */
export function autocastTick(): void {
  if (bots.size === 0) return;
  for (const name of bots) {
    if (randomFn() >= config.chance) continue;
    const idx = Math.floor(randomFn() * BOT_SPELLS.length);
    const spellId = BOT_SPELLS[idx]!;
    void castAsBot(name, spellId, config.level).catch((err: unknown) => {
      log.error("bot autocast failed", { bot: name, spellId, err: String(err) });
    });
  }
}

export function registerBotAutocaster(): void {
  if (!config.enabled) {
    log.info("bot autocaster disabled — skipping registration");
    return;
  }
  register({
    name: "bot-autocaster",
    everyMs: config.intervalMs,
    tick: () => {
      try {
        autocastTick();
      } catch (err: unknown) {
        log.error("bot autocaster tick error", { err: String(err) });
      }
    },
  });
}

// --------------------------------------------------------------------------
// Test-only helpers
// --------------------------------------------------------------------------

export function _reset(): void {
  loadConfigFromEnv();
  randomFn = Math.random;
}

export function _setConfig(opts: Partial<Config>): void {
  config = { ...config, ...opts };
}

export function _getConfig(): Readonly<Config> {
  return { ...config };
}

export function _spells(): readonly string[] {
  return BOT_SPELLS;
}
