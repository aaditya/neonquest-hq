// modifySpeed / modifyRubber — temporary physics overrides reset each round
// by everytime.cfg's freestyle.sty re-INCLUDE. Currently apply globally;
// per-player variants land when Phase 1 CP4 probes whether the engine
// accepts per-player physics commands.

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
