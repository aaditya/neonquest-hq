// Scaling matrix — single source of truth for every level-dependent number.
//
// Every spell, status, item, and balance decision references these functions.
// They are pure (no I/O, no DB) and exported with their constants in
// `src/game/scaling/constants.ts` so test suites and admin tooling can
// reason about boundaries without re-implementing the math.
//
// See `neonquest_roadmap.md` § "The scaling matrix" for the design rationale.
// Reference values at L1/L100/L500/L1000 are pinned by the tests in
// `tests/scaling.test.ts` so any constant change is caught immediately.

import { SCALING } from "./constants.js";

/**
 * Time (ms) the caster spends in the "casting" state before resolution.
 * Exponential decay from 5000ms at L1 to ~10ms at L1000.
 */
export function castTime(level: number): number {
  return SCALING.castTime.base * Math.exp(-SCALING.castTime.k * Math.max(0, level));
}

/**
 * Time (ms) during which a counter-spell can interrupt this cast. Always
 * a fraction of castTime — see constants.ts for the invariant rationale.
 */
export function interruptWindow(level: number): number {
  return castTime(level) * SCALING.interruptWindow.fraction;
}

/**
 * Multiplier on a spell's base duration. Higher level → spells last longer.
 * Square-root curve: gentle early, ramps over time.
 */
export function durationMult(level: number): number {
  return Math.pow(1 + Math.max(0, level) / SCALING.durationMult.divisor, SCALING.durationMult.exponent);
}

/**
 * Multiplier on a spell's base mana cost. Higher level → spells cost less.
 * Hyperbolic: gracefully approaches a floor without ever reaching zero.
 */
export function manaCostMult(level: number): number {
  return 1 / (1 + Math.max(0, level) / SCALING.manaCostMult.divisor);
}

/**
 * Absolute mana ceiling at a given level. Polynomial (L²) — at L1000 a god
 * has ~1M mana, ~200× a fresh L1 player. Bounded enough to render in chat.
 */
export function manaMax(level: number): number {
  const l = Math.max(0, level);
  return SCALING.manaMax.base + l * l * SCALING.manaMax.coefficient;
}

/**
 * XP required to reach `level`. Quadratic — L1000 = 4M XP, targeting
 * ~600h of active play at ~110 XP/min averaged.
 */
export function xpForLevel(level: number): number {
  const l = Math.max(0, level);
  return Math.floor(SCALING.xp.coefficient * l * l);
}

/**
 * Inverse of xpForLevel — current level given accumulated XP.
 * Floor(sqrt(xp / coefficient)). 0 XP → L0.
 */
export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / SCALING.xp.coefficient));
}
