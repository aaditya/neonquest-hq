// Targeting strategies — pure resolution from caster + game state to a
// ResolvedTarget. Effects then read whichever slot of the target they need.

import { onGrid, getPosition } from "../session.js";
import type { ResolvedTarget, TargetingKey } from "../spells/types.js";

function pickRandomOther(caster: string): string | null {
  const candidates: string[] = [];
  for (const n of onGrid) if (n !== caster) candidates.push(n);
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)]!;
}

export function resolveTarget(key: TargetingKey, caster: string, radius = 12): ResolvedTarget {
  switch (key) {
    case "self":
      return {
        kind: "single",
        player: caster,
        point: getPosition(caster) ?? null,
      };

    case "random-other-on-grid": {
      const t = pickRandomOther(caster);
      if (!t) return { kind: "none", reason: "no other players on the grid" };
      return { kind: "single", player: t, point: getPosition(t) ?? null };
    }

    case "aoe-at-caster": {
      const pos = getPosition(caster);
      return {
        kind: "aoe",
        point: pos ?? null,
        radius,
        players: [caster],
      };
    }

    case "aoe-at-target": {
      const t = pickRandomOther(caster);
      if (!t) {
        // Graceful fallback: AoE near the caster but the caller will know
        // there was no specific target.
        return {
          kind: "aoe",
          point: getPosition(caster) ?? null,
          radius,
          players: [],
        };
      }
      return {
        kind: "aoe",
        point: getPosition(t) ?? null,
        radius,
        players: [t],
      };
    }
  }
}
