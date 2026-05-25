// Two-phase cast machine. Flow:
//
//   1.  Look up the SpellDef.
//   2.  Pure validation — on-grid, level, cooldown, mana, status gates
//       (silenced) — exported as `validateCast` for unit testing.
//   3.  Deduct mana, set cooldown, resolve target (confused re-rolls here).
//   4.  Compute castTimeMs (override > scaling > instant). If 0, resolve
//       immediately. Otherwise:
//         a. Announce the cast intent to the server.
//         b. Register an ActiveCast row.
//         c. Schedule resolveActiveCast(id) via setTimeout.
//       Counter spells can intercept any time before interruptUntilMs.
//   5.  On resolve: if countered, apply the action (negate skips effects,
//       reflect redirects target). Else run effects in order. Write one
//       CombatLog row reflecting the final outcome.
//
// Effects communicate side effects via the command queue, so a slow Prisma
// write inside an effect doesn't block the next effect's queueing.

import { getPlayer, logCast, setMana, type CombatLogEntry } from "../../db/repo.js";
import type { CastResult } from "@prisma/client";
import { sayTo, say } from "../../armagetron/commands.js";
import { err, info, name as nameC, spell as spellC, warn } from "../../armagetron/colors.js";
import { onGrid } from "../session.js";
import { log } from "../../log.js";
import { resolveTarget } from "../targeting/index.js";
import { castTime as scaledCastTime } from "../scaling/index.js";
import { listFor as listStatusesFor } from "../status/state.js";
import { getStatusDef } from "../status/registry.js";
import type { StatusGates } from "../status/types.js";
import { getSpell } from "./registry.js";
import * as active from "./active-casts.js";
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
  /** True iff player has a `silenced` status active. */
  silenced?: boolean;
  /** Mana cost after applying any status multipliers. */
  effectiveManaCost?: number;
  /** True iff player has a cast still in window. One cast at a time per caster. */
  alreadyCasting?: boolean;
}): ValidationResult {
  const {
    spell, player, cooldownExpiresAt, nowSec, isOnGrid,
    silenced = false, alreadyCasting = false,
  } = args;
  const effectiveManaCost = args.effectiveManaCost ?? spell.manaCost;
  if (!isOnGrid) {
    return { ok: false, reason: "You must be alive and on the grid to cast spells." };
  }
  if (silenced) {
    return { ok: false, reason: "You are silenced and cannot cast." };
  }
  if (alreadyCasting) {
    return { ok: false, reason: "You're already casting a spell." };
  }
  const gate = spell.levelGate ?? 0;
  if (gate > player.level) {
    return { ok: false, reason: `${spell.id} requires level ${gate} (you are ${player.level}).` };
  }
  if (cooldownExpiresAt > nowSec) {
    const remaining = Math.ceil(cooldownExpiresAt - nowSec);
    return { ok: false, reason: `${spell.id} on cooldown (${remaining}s).` };
  }
  if (player.mana < effectiveManaCost) {
    return {
      ok: false,
      reason: `Not enough mana for ${spell.id}: need ${effectiveManaCost}, have ${player.mana}.`,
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
// Helpers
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
  // Fire-and-forget — telemetry latency must not enter the combat path.
  logCast(entry).catch((e: unknown) => {
    log.error("combat log write failed", { caster: entry.caster, spellId: entry.spellId, err: String(e) });
  });
}

/**
 * Walk every active status on the player and OR/multiply their gate values
 * into a composite. Status defs that don't declare gates contribute nothing.
 * This is the single point where cast-time validation reads the status
 * layer; specific status ids never appear here by design.
 */
function gatesFor(player: string): Required<{ [K in keyof StatusGates]: StatusGates[K] }> {
  const out: Required<{ [K in keyof StatusGates]: StatusGates[K] }> = {
    cantCast: false,
    cantUseItems: false,
    randomTargeting: false,
    castTimeMult: 1,
    manaCostMult: 1,
  };
  for (const s of listStatusesFor(player)) {
    const def = getStatusDef(s.id);
    const g = def?.gates;
    if (!g) continue;
    if (g.cantCast) out.cantCast = true;
    if (g.cantUseItems) out.cantUseItems = true;
    if (g.randomTargeting) out.randomTargeting = true;
    if (g.castTimeMult !== undefined) out.castTimeMult = (out.castTimeMult ?? 1) * g.castTimeMult;
    if (g.manaCostMult !== undefined) out.manaCostMult = (out.manaCostMult ?? 1) * g.manaCostMult;
  }
  return out;
}

function redirectToCaster(target: ResolvedTarget, caster: string): ResolvedTarget {
  if (target.kind === "single") return { ...target, player: caster };
  if (target.kind === "aoe") return { ...target, players: [caster] };
  return target;
}

function effectiveCastTimeMs(spell: SpellDef, casterLevel: number): number {
  if (spell.instant) return 0;
  if (spell.castTimeMs !== undefined) return Math.max(0, spell.castTimeMs);
  return scaledCastTime(casterLevel);
}

// --------------------------------------------------------------------------
// Resolve — fire effects, write the CombatLog row.
// --------------------------------------------------------------------------

export async function resolveActiveCast(id: string): Promise<void> {
  const c = active.get(id);
  if (!c) return;
  if (c.status === "resolved" || c.status === "rejected") return;

  const startedAt = c.startedAtMs;
  let target = c.target;
  let result: CastResult = "OK";
  let reason: string | null = null;

  // Status-driven target re-roll. Any status with `gates.randomTargeting`
  // active on the caster (currently confused, but the check is data-driven)
  // re-resolves random-other-on-grid at the moment of resolution.
  if (gatesFor(c.caster).randomTargeting && c.spell.targeting === "random-other-on-grid") {
    target = resolveTarget("random-other-on-grid", c.caster);
  }

  if (c.status === "countered-negate" || c.status === "countered-absorb") {
    result = "INTERRUPTED";
    reason = `negated by ${c.counteredBy ?? "?"}`;
    active.markResolved(id);
    writeLog({
      caster: c.caster,
      spellId: c.spell.id,
      result,
      reason,
      latencyMs: Date.now() - startedAt,
      ...targetMeta(target),
    });
    sayTo(c.caster, warn(`${c.spell.id} was countered by ${c.counteredBy ?? "?"}.`));
    return;
  }

  if (c.status === "countered-reflect") {
    target = redirectToCaster(target, c.caster);
    result = "REFLECTED";
    reason = `reflected by ${c.counteredBy ?? "?"}`;
    say(info(`${nameC(c.counteredBy ?? "?")} reflects ${spellC(c.spell.id)} back at ${nameC(c.caster)}!`));
  }

  // weaken / echo are TODOs — for now they run normally and we annotate.
  if (c.status === "countered-weaken") {
    reason = `weakened by ${c.counteredBy ?? "?"}`;
  }
  if (c.status === "countered-echo") {
    reason = `echoed by ${c.counteredBy ?? "?"}`;
  }

  if (target.kind === "none") {
    active.markResolved(id);
    writeLog({
      caster: c.caster,
      spellId: c.spell.id,
      result: "NO_TARGET",
      reason: target.reason,
      latencyMs: Date.now() - startedAt,
    });
    sayTo(c.caster, warn(target.reason));
    return;
  }

  const ctx: CastContext = {
    caster: c.caster,
    casterLevel: c.casterLevel,
    target,
    spell: c.spell,
    activeCastId: id,
  };

  log.info("resolve", { name: c.caster, spell: c.spell.id, target: target.kind, status: c.status });

  for (const effect of c.spell.effects) {
    try {
      await effect(ctx);
    } catch (e: unknown) {
      result = "ERROR";
      reason = e instanceof Error ? e.message : String(e);
      log.error("effect error", { spell: c.spell.id, err: e instanceof Error ? e.stack : String(e) });
    }
  }

  active.markResolved(id);
  writeLog({
    caster: c.caster,
    spellId: c.spell.id,
    result,
    reason,
    latencyMs: Date.now() - startedAt,
    ...targetMeta(target),
  });
}

// --------------------------------------------------------------------------
// Cast entry point — what handleCast / chat router calls.
// --------------------------------------------------------------------------

export async function cast(name: string, spellId: string): Promise<void> {
  const startedAt = Date.now();
  const spell = getSpell(spellId);
  if (!spell) {
    sayTo(name, err(`Unknown spell: ${spellId}`));
    writeLog({
      caster: name, spellId,
      result: "REJECTED", reason: "unknown spell",
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  const player = await getPlayer(name);
  if (!player) {
    sayTo(name, err("Player record not found. Reconnect to initialize."));
    writeLog({
      caster: name, spellId,
      result: "REJECTED", reason: "no player record",
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  const nowSec = Date.now() / 1000;
  const gates = gatesFor(name);
  const effectiveManaCost = Math.ceil(spell.manaCost * (gates.manaCostMult ?? 1));

  const v = validateCast({
    spell,
    player: { level: player.level, mana: player.mana },
    cooldownExpiresAt: cooldownExpiresAt(name, spellId),
    nowSec,
    isOnGrid: onGrid.has(name),
    silenced: !!gates.cantCast,
    effectiveManaCost,
    alreadyCasting: !!active.getActiveForCaster(name),
  });
  if (!v.ok) {
    sayTo(name, warn(v.reason));
    writeLog({
      caster: name, spellId,
      result: "REJECTED", reason: v.reason,
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  // Deduct mana + set cooldown before the cast window opens so a slow DB
  // write can't let a player double-cast.
  await setMana(name, player.mana - effectiveManaCost);
  setCooldown(name, spellId, nowSec + spell.cooldownSec);

  const target = resolveTarget(spell.targeting, name);
  if (target.kind === "none") {
    sayTo(name, warn(target.reason));
    writeLog({
      caster: name, spellId,
      result: "NO_TARGET", reason: target.reason,
      latencyMs: Date.now() - startedAt,
      ...targetMeta(target),
    });
    return;
  }

  const castTimeMs = effectiveCastTimeMs(spell, player.level);
  const nowMs = Date.now();
  const interruptUntilMs = nowMs + castTimeMs * 0.4;
  const resolveAtMs = nowMs + castTimeMs;
  const id = active.nextCastId(name);

  active.register({
    id,
    caster: name,
    casterLevel: player.level,
    spell,
    target,
    startedAtMs: startedAt,
    resolveAtMs,
    interruptUntilMs,
    castTimeMs,
    status: "pending",
  });

  if (castTimeMs > 0) {
    // Broadcast cast intent so opponents have a chance to counter. The
    // window-close timing is what gates counters server-side; this is just
    // the UI heads-up.
    say(info(`${nameC(name)} is casting ${spellC(spell.id)}...`));
    setTimeout(() => {
      resolveActiveCast(id).catch((e: unknown) => {
        log.error("resolve error", { id, err: String(e) });
      });
    }, castTimeMs).unref();
    return;
  }

  // Instant cast — resolve inline so callers (and tests) see effects fire
  // before cast() returns.
  await resolveActiveCast(id);
}

/**
 * Bot cast path (CP13). Bots have no Player row, so the human cast()
 * pipeline's DB lookup + mana deduction don't apply. Same two-phase
 * pipeline otherwise: cooldown / on-grid / silenced / already-casting
 * gates, cast window with counter visibility, resolve.
 *
 * `level` controls scaled cast time only — bots don't level up. Default
 * 100 puts cast times around 2.7s, snappy enough that bots feel reactive
 * without being un-counter-able.
 *
 * Rejection paths are silent (no chat noise, no CombatLog row). Bots that
 * can't cast right now just skip this attempt; the autocaster will try
 * them again later.
 */
export async function castAsBot(name: string, spellId: string, level = 100): Promise<void> {
  const startedAt = Date.now();
  const spell = getSpell(spellId);
  if (!spell) return;

  const nowSec = Date.now() / 1000;
  const gates = gatesFor(name);

  const v = validateCast({
    spell,
    player: { level, mana: Number.MAX_SAFE_INTEGER },
    cooldownExpiresAt: cooldownExpiresAt(name, spellId),
    nowSec,
    isOnGrid: onGrid.has(name),
    silenced: !!gates.cantCast,
    effectiveManaCost: 0,
    alreadyCasting: !!active.getActiveForCaster(name),
  });
  if (!v.ok) return;

  setCooldown(name, spellId, nowSec + spell.cooldownSec);

  const target = resolveTarget(spell.targeting, name);
  if (target.kind === "none") return;

  const castTimeMs = effectiveCastTimeMs(spell, level);
  const nowMs = Date.now();
  const interruptUntilMs = nowMs + castTimeMs * 0.4;
  const resolveAtMs = nowMs + castTimeMs;
  const id = active.nextCastId(name);

  active.register({
    id,
    caster: name,
    casterLevel: level,
    spell,
    target,
    startedAtMs: startedAt,
    resolveAtMs,
    interruptUntilMs,
    castTimeMs,
    status: "pending",
  });

  if (castTimeMs > 0) {
    say(info(`${nameC(name)} is casting ${spellC(spell.id)}...`));
    setTimeout(() => {
      resolveActiveCast(id).catch((e: unknown) => {
        log.error("resolve error", { id, err: String(e) });
      });
    }, castTimeMs).unref();
    return;
  }

  await resolveActiveCast(id);
}
