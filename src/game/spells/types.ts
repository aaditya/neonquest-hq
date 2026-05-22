// Shared types for the component spell system.
//
// A SpellDef is a pure declarative record: id, costs, targeting strategy,
// and a list of effects to run in order. Effects close over their config
// (e.g. `spawnZone({ radius: 12 })`) and share a CastContext.

import type { Position } from "../session.js";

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
  spell: SpellDef;
}

export type EffectFn = (ctx: CastContext) => Promise<void> | void;

export interface SpellDef {
  /** Stable id; also the chat command (`/fireball`). */
  id: string;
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
}
