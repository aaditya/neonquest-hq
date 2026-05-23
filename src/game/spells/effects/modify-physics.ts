// Physics-override effects. Two flavours:
//
//  * Global (CYCLE_SPEED, CYCLE_RUBBER) — set for everyone on the server.
//    Reset each round by everytime.cfg's freestyle.sty re-INCLUDE.
//  * Per-caster — flip the override on the caster only via the speculative
//    `<COMMAND> <player> <value>` syntax. Per-player overrides do NOT get
//    reset by the global INCLUDE, so any spell using them must register a
//    cleanup path (see turbo.ts).

import { emit } from "../../../armagetron/commands.js";
import type { EffectFn } from "../types.js";

export const modifySpeed =
  (value: number): EffectFn =>
  () => {
    emit({ kind: "CYCLE_SPEED", value });
  };

export const modifyRubber =
  (value: number): EffectFn =>
  () => {
    emit({ kind: "CYCLE_RUBBER", value });
  };

/**
 * Set the caster's per-player CYCLE_BRAKE. Negative values flip the engine's
 * brake polarity so the brake button accelerates instead of decelerates.
 */
export const modifyBrakePlayer =
  (value: number): EffectFn =>
  (ctx) => {
    emit({ kind: "CYCLE_BRAKE_PLAYER", player: ctx.caster, value });
  };
