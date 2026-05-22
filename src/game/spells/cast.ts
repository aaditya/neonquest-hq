// Spell cast orchestrator.
//
// Flow:
//   1. Look up the SpellDef in the registry.
//   2. Pure validation (on-grid, level, cooldown, mana) — `validateCast`
//      lives here as an exported pure function for unit testing.
//   3. Deduct mana, set cooldown.
//   4. Resolve target via the targeting strategy.
//   5. Run each effect in order, awaiting async ones.
//
// Effects communicate side effects via the command queue, so a slow Prisma
// write inside an effect doesn't block the next effect's queueing — only
// the await itself.

import { getPlayer, logCast, setMana, type CombatLogEntry } from "../../db/repo.js";
import { sayTo } from "../../armagetron/commands.js";
import { err, warn } from "../../armagetron/colors.js";
import { onGrid } from "../session.js";
import { log } from "../../log.js";
import { resolveTarget } from "../targeting/index.js";
import { getSpell } from "./registry.js";
import type { CastContext, ResolvedTarget, SpellDef } from "./types.js";

// --------------------------------------------------------------------------
// Pure validation — exported for unit tests so we don't need to mock Prisma.
// --------------------------------------------------------------------------

export type ValidationResult =
  | { ok: true }
  | { ok: false; reason: string };

export function validateCast(args: {
  spell: SpellDef;
  player: { level: number; mana: number };
  cooldownExpiresAt: number;
  nowSec: number;
  isOnGrid: boolean;
}): ValidationResult {
  const { spell, player, cooldownExpiresAt, nowSec, isOnGrid } = args;
  if (!isOnGrid) {
    return { ok: false, reason: "You must be alive and on the grid to cast spells." };
  }
  const gate = spell.levelGate ?? 0;
  if (gate > player.level) {
    return { ok: false, reason: `${spell.id} requires level ${gate} (you are ${player.level}).` };
  }
  if (cooldownExpiresAt > nowSec) {
    const remaining = Math.ceil(cooldownExpiresAt - nowSec);
    return { ok: false, reason: `${spell.id} on cooldown (${remaining}s).` };
  }
  if (player.mana < spell.manaCost) {
    return {
      ok: false,
      reason: `Not enough mana for ${spell.id}: need ${spell.manaCost}, have ${player.mana}.`,
    };
  }
  return { ok: true };
}

// --------------------------------------------------------------------------
// Cooldown store — in-memory map of (player, spell) → expiresAt seconds.
// --------------------------------------------------------------------------

const cooldowns = new Map<string, Map<string, number>>();

function cooldownExpiresAt(player: string, spellId: string): number {
  return cooldowns.get(player)?.get(spellId) ?? 0;
}

function setCooldown(player: string, spellId: string, expiresAt: number): void {
  let perPlayer = cooldowns.get(player);
  if (!perPlayer) {
    perPlayer = new Map();
    cooldowns.set(player, perPlayer);
  }
  perPlayer.set(spellId, expiresAt);
}

/** Test-only: clear all cooldowns. */
export function resetCooldowns(): void {
  cooldowns.clear();
}

// --------------------------------------------------------------------------
// Cast entry point — what handleCast / chat router calls.
// --------------------------------------------------------------------------

function targetMeta(target: ResolvedTarget): Pick<CombatLogEntry, "targetName" | "targetX" | "targetY"> {
  if (target.kind === "single") {
    return {
      targetName: target.player,
      targetX: target.point?.x ?? null,
      targetY: target.point?.y ?? null,
    };
  }
  if (target.kind === "aoe") {
    return {
      targetName: target.players[0] ?? null,
      targetX: target.point?.x ?? null,
      targetY: target.point?.y ?? null,
    };
  }
  return { targetName: null, targetX: null, targetY: null };
}

function writeLog(entry: CombatLogEntry): void {
  // Fire-and-forget so telemetry latency doesn't enter the combat path. We
  // still log failures via the logger.
  logCast(entry).catch((e: unknown) => {
    log.error("combat log write failed", { caster: entry.caster, spellId: entry.spellId, err: String(e) });
  });
}

export async function cast(name: string, spellId: string): Promise<void> {
  const startedAt = Date.now();
  const spell = getSpell(spellId);
  if (!spell) {
    sayTo(name, err(`Unknown spell: ${spellId}`));
    writeLog({
      caster: name,
      spellId,
      result: "REJECTED",
      reason: "unknown spell",
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  const player = await getPlayer(name);
  if (!player) {
    sayTo(name, err("Player record not found. Reconnect to initialize."));
    writeLog({
      caster: name,
      spellId,
      result: "REJECTED",
      reason: "no player record",
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  const nowSec = Date.now() / 1000;
  const v = validateCast({
    spell,
    player: { level: player.level, mana: player.mana },
    cooldownExpiresAt: cooldownExpiresAt(name, spellId),
    nowSec,
    isOnGrid: onGrid.has(name),
  });
  if (!v.ok) {
    sayTo(name, warn(v.reason));
    writeLog({
      caster: name,
      spellId,
      result: "REJECTED",
      reason: v.reason,
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  // Deduct mana + set cooldown before the effect runs so a slow DB write
  // can't let a player double-cast.
  await setMana(name, player.mana - spell.manaCost);
  setCooldown(name, spellId, nowSec + spell.cooldownSec);

  const target = resolveTarget(spell.targeting, name);
  if (target.kind === "none") {
    sayTo(name, warn(target.reason));
    writeLog({
      caster: name,
      spellId,
      result: "NO_TARGET",
      reason: target.reason,
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  const ctx: CastContext = {
    caster: name,
    casterLevel: player.level,
    target,
    spell,
  };

  log.info("cast", { name, spell: spell.id, target: target.kind });

  let result: "OK" | "ERROR" = "OK";
  let errorReason: string | null = null;
  for (const effect of spell.effects) {
    try {
      await effect(ctx);
    } catch (e: unknown) {
      result = "ERROR";
      errorReason = e instanceof Error ? e.message : String(e);
      log.error("effect error", { spell: spell.id, err: e instanceof Error ? e.stack : String(e) });
    }
  }

  writeLog({
    caster: name,
    spellId,
    result,
    reason: errorReason,
    latencyMs: Date.now() - startedAt,
    ...targetMeta(target),
  });
}
