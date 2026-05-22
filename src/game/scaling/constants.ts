// Constants for the scaling matrix.
//
// These numbers are LOAD-BEARING — they determine balance across all 2000
// future spells, every status duration, every progression milestone.
// Changing them silently breaks pacing globally. The roadmap doc fixes the
// L1/L100/L500/L1000 reference values; the test suite locks those values.
//
// Tweak iteratively guided by `CombatLog` telemetry, not vibes.

export const SCALING = {
  /**
   * castTime(L) = base × exp(-k × L)
   * Pins: castTime(1) ≈ 4969ms, castTime(1000) ≈ 10ms
   * k = -ln(target/base) / L  →  -ln(10/5000) / 1000 ≈ 0.00621
   */
  castTime: {
    base: 5000,
    k: 0.00621,
  },

  /**
   * interruptWindow(L) = castTime(L) × fraction
   *
   * The interrupt window is the leading portion of cast time during which
   * a counter-spell can cancel/reflect/absorb the cast. Pinned as a
   * fraction (not an independent decay) so the invariant
   *   interruptWindow(L) ≤ castTime(L)
   * is mathematically guaranteed at all levels. Otherwise: at high L the
   * two curves cross and "interrupt window > cast time" makes no sense.
   *
   * 0.4 = the first 40% of the cast is interruptible. The remaining 60% is
   * commit time (cast is locked in, effects still pending).
   */
  interruptWindow: {
    fraction: 0.4,
  },

  /**
   * durationMult(L) = (1 + L/divisor)^exponent
   * Pins: durationMult(100) ≈ 1.41, durationMult(1000) ≈ 3.32
   */
  durationMult: {
    divisor: 100,
    exponent: 0.5,
  },

  /**
   * manaCostMult(L) = 1 / (1 + L/divisor)
   * Pins: manaCostMult(100) ≈ 0.667, manaCostMult(1000) ≈ 0.166
   */
  manaCostMult: {
    divisor: 200,
  },

  /**
   * manaMax(L) = base + L² × coefficient
   * Pins: manaMax(100) = 11000, manaMax(1000) = 1_001_000
   */
  manaMax: {
    base: 1000,
    coefficient: 1,
  },

  /**
   * xpForLevel(L) = coefficient × L²
   * Pins: xpForLevel(100) = 40_000, xpForLevel(1000) = 4_000_000
   * Target: ~600h to L1000 at ~110 XP/min active play.
   */
  xp: {
    coefficient: 4,
  },
} as const;
