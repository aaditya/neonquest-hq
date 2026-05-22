// spawnZone — drop a death zone at the target's point. Used by AoE spells
// like fireball. Includes the caster-safety outward velocity since per-zone
// owner exclusion isn't yet verified in our Armagetron build.

import { spawnDeathZone } from "../../../armagetron/commands.js";
import type { EffectFn } from "../types.js";

export interface SpawnZoneOpts {
  /** Initial radius. */
  radius?: number;
  /** Per-second radius change. Negative = shrinks. */
  growth?: number;
  /**
   * Outward velocity from the caster. The zone is given a direction such
   * that it drifts away from the caster's position at this speed. Set 0 to
   * leave the zone stationary. Default 45 (faster than CYCLE_SPEED 30).
   */
  outwardVelocity?: number;
  /** Random fractional offset in spawn distance. Default 30. */
  spread?: number;
}

export const spawnZone =
  (opts: SpawnZoneOpts = {}): EffectFn =>
  (ctx) => {
    const point =
      ctx.target.kind === "aoe" ? ctx.target.point :
      ctx.target.kind === "single" ? ctx.target.point :
      null;
    const radius =
      opts.radius ?? (ctx.target.kind === "aoe" ? ctx.target.radius : 12);
    const growth = opts.growth ?? -0.3;
    const v = opts.outwardVelocity ?? 45;
    const spread = opts.spread ?? 30;

    // Fall back to map center if no position is known. With PLAYER_GRIDPOS
    // verified working, this only triggers in the first few moments before
    // any tick has been received.
    const cx = point?.x ?? 200;
    const cy = point?.y ?? 200;

    const angle = Math.random() * Math.PI * 2;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const dist = radius + 20 + Math.random() * spread;
    const x = Math.round(cx + ux * dist);
    const y = Math.round(cy + uy * dist);
    const xdir = v === 0 ? 0 : Math.round(ux * v);
    const ydir = v === 0 ? 0 : Math.round(uy * v);

    spawnDeathZone(x, y, radius, { xdir, ydir, growth });
  };
