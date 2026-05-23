// /status — list every active status on the requester with the time
// remaining. Empty state gets a single info line.

import { sayTo } from "../../armagetron/commands.js";
import { info, warn } from "../../armagetron/colors.js";
import { listFor } from "../../game/status/state.js";
import { getStatusDef } from "../../game/status/registry.js";

const CATEGORY_COLOR: Record<string, (s: string) => string> = {
  dot: warn,
  cc: warn,
  debuff: warn,
  buff: info,
  hex: warn,
};

export async function handleStatus(name: string): Promise<void> {
  const active = listFor(name);
  if (active.length === 0) {
    sayTo(name, info("No active statuses."));
    return;
  }
  const nowMs = Date.now();
  // Sort by remaining time ascending so the soonest-to-expire shows first.
  active.sort((a, b) => a.expiresAtMs - b.expiresAtMs);
  for (const s of active) {
    const def = getStatusDef(s.id);
    if (!def) continue;
    const remainingSec = Math.max(0, Math.ceil((s.expiresAtMs - nowMs) / 1000));
    const colour = CATEGORY_COLOR[def.category] ?? info;
    sayTo(name, colour(`${def.name} [${def.category}] — ${remainingSec}s`));
  }
}
