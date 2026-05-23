// Shared types for the component spell system.
//
// A SpellDef is a pure declarative record: id, category, costs, targeting
// strategy, and a list of effects to run in order. Effects close over their
// config (e.g. `spawnZone({ radius: 12 })`) and share a CastContext.
//
// CP3 added the cast/counter pipeline. Spells now have an optional cast
// window (`castTimeMs` or scaled `castTime(level)`); counter-spells declare
// what categories they intercept via `counters`.

import type { Position } from "../session.js";
import type { SpellCategory } from "./categories.js";

export type TargetingKey =
  | "self"
  | "random-other-on-grid"
  | "aoe-at-caster"
  | "aoe-at-target";

export type ResolvedTarget =
  | { kind: "none"; reason: string }
  | { kind: "single"; player: string; point: Position | null }
  | { kind: "aoe"; point: Position | null; radius: number; players: string[] };

export interface CastContext {
  caster: string;
  casterLevel: number;
  target: ResolvedTarget;
  /** Present for spell casts; absent when an item or one-off effect runs the
   *  pipeline. Effects that read this (counter, anything category-aware
   *  about the casting spell) must guard accordingly. */
  spell?: SpellDef;
  /** Active-cast id for the spell currently resolving. Counter effects use
   *  this to skip self-matching and to look up the active-casts table.
   *  Absent for item uses. */
  activeCastId?: string;
}

export type EffectFn = (ctx: CastContext) => Promise<void> | void;

/**
 * Counter resolution actions. Each is what happens to the incoming cast
 * when this counter intercepts it.
 *
 *   negate  — incoming cast cancelled, no effects run
 *   reflect — incoming cast resolves but with its caster as the target
 *   absorb  — incoming cast cancelled; counter's caster gets a benefit
 *             (handled by additional effects on the counter spell)
 *   weaken  — incoming cast runs at reduced intensity (TODO: per-effect
 *             intensity hook; currently treated as negate)
 *   echo    — incoming cast resolves, then a copy resolves for the
 *             counter's caster (TODO: deferred replay; currently OK only)
 */
export type CounterAction = "negate" | "reflect" | "absorb" | "weaken" | "echo";

export interface CounterConfig {
  /** Categories this counter can intercept. */
  categories: SpellCategory[];
  /** Action applied to the matched cast. */
  action: CounterAction;
  /**
   * Counter mana cost as a fraction of the *incoming* spell's manaCost
   * (per roadmap: 60–80%). Default 0.7. If no cast was intercepted the
   * counter falls back to its own `manaCost` (the user wasted the cast).
   */
  manaCostFraction?: number;
}

export interface SpellDef {
  /** Stable id; also the chat command (`/fireball`). */
  id: string;
  /** Required: one of 17 categories. Used for counter matching + balance review. */
  category: SpellCategory;
  manaCost: number;
  cooldownSec: number;
  /** Minimum level to cast. 0 = always available. */
  levelGate?: number;
  /** How `cast()` picks the affected entities. */
  targeting: TargetingKey;
  /** Effects run sequentially. Side effects are emitted to the command queue. */
  effects: EffectFn[];
  /** Optional flavor text for /spells listing. */
  display?: string;
  /**
   * Explicit cast-window duration override. If unset, the engine uses
   * scaling.castTime(casterLevel). Set 0 (or `instant: true`) for spells
   * that should resolve same-tick — counter spells, instant utilities.
   */
  castTimeMs?: number;
  /** Skip the cast window entirely. Equivalent to castTimeMs = 0. */
  instant?: boolean;
  /** Counter-spell configuration. Present on counter category spells. */
  counters?: CounterConfig;
}
