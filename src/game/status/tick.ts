// Status tick driver. Registered on the unified tick loop; walks every
// active status and either calls onTick (if gated cadence matches) or
// expires it (if past expiresAtMs).

import { register, TICK_MS } from "../../runtime/tick.js";
import { entries } from "./state.js";
import { remove } from "./apply.js";
import { getStatusDef } from "./registry.js";

function statusTick(): void {
  const nowMs = Date.now();
  for (const [player, status] of entries()) {
    if (status.expiresAtMs <= nowMs) {
      remove(player, status.id);
      continue;
    }
    status.tickCount++;
    const def = getStatusDef(status.id);
    if (!def?.onTick) continue;
    const cadenceMs = def.tickEveryMs ?? 1000;
    const every = Math.max(1, Math.round(cadenceMs / TICK_MS));
    if (status.tickCount % every !== 0) continue;
    def.onTick(player, status);
  }
}

export function registerStatusTicker(): void {
  register({ name: "status", tick: statusTick });
}
