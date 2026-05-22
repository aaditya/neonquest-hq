// Periodic mana regen for active players, driven by the unified tick loop.
// Runs every MANA.REGEN_TICK_SEC seconds (= TICK_MS / 1000 × everyN); each
// run adds MANA.REGEN_PER_TICK to every active player, clamped at manaMax.

import { prisma } from "../db/client.js";
import { MANA } from "../config.js";
import { active } from "./session.js";
import { register } from "../runtime/tick.js";

async function manaTick(): Promise<void> {
  const names = [...active];
  if (names.length === 0) return;
  // One round-trip: increment mana, clamp via raw SQL since Prisma can't
  // express LEAST(mana + N, mana_max) declaratively.
  await prisma.$executeRaw`
    UPDATE "Player"
    SET mana = LEAST(mana + ${MANA.REGEN_PER_TICK}, "manaMax")
    WHERE "authName" = ANY(${names}::text[])
  `;
}

export function registerManaTicker(): void {
  register({
    name: "mana-regen",
    everyMs: MANA.REGEN_TICK_SEC * 1000,
    tick: manaTick,
  });
}
