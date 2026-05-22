// Thin domain repository over Prisma. Keeps `prisma` calls out of game/*
// modules so the schema can evolve without rippling.

import type { CastResult, ItemKind, Player, Prisma, XpReason } from "@prisma/client";
import { prisma } from "./client.js";
import { MANA } from "../config.js";
import { levelForXp } from "../game/level-math.js";

export type PlayerWithInventory = Player & {
  inventory: { kind: ItemKind; qty: number }[];
};

export async function getOrCreatePlayer(authName: string): Promise<PlayerWithInventory> {
  return prisma.player.upsert({
    where: { authName },
    create: {
      authName,
      mana: MANA.BASE_MAX,
      manaMax: MANA.BASE_MAX,
    },
    update: {},
    include: { inventory: true },
  });
}

export async function getPlayer(authName: string): Promise<PlayerWithInventory | null> {
  return prisma.player.findUnique({
    where: { authName },
    include: { inventory: true },
  });
}

export async function awardXp(
  authName: string,
  delta: number,
  reason: XpReason,
): Promise<{ oldLevel: number; newLevel: number; newXp: number }> {
  // Single transaction: load → compute → write player + ledger.
  return prisma.$transaction(async (tx) => {
    const p = await tx.player.findUniqueOrThrow({ where: { authName } });
    const oldXp = p.xp;
    const newXp = Math.max(0, oldXp + delta);
    const oldLevel = p.level;
    const newLevel = levelForXp(newXp);
    const newManaMax = MANA.BASE_MAX + newLevel * MANA.PER_LEVEL;
    // On level-up, refill mana. On level-down, clamp.
    const newMana =
      newLevel > oldLevel
        ? newManaMax
        : Math.min(p.mana, newManaMax);

    await tx.player.update({
      where: { authName },
      data: { xp: newXp, level: newLevel, mana: newMana, manaMax: newManaMax },
    });
    await tx.xpLedger.create({
      data: {
        playerAuth: authName,
        delta,
        reason,
        oldXp,
        newXp,
        oldLevel,
        newLevel,
      },
    });
    return { oldLevel, newLevel, newXp };
  });
}

export async function setMana(authName: string, mana: number): Promise<void> {
  await prisma.player.update({ where: { authName }, data: { mana } });
}

export async function addItem(authName: string, kind: ItemKind, qty: number): Promise<void> {
  await prisma.inventoryItem.upsert({
    where: { playerAuth_kind: { playerAuth: authName, kind } },
    create: { playerAuth: authName, kind, qty },
    update: { qty: { increment: qty } },
  });
}

/**
 * Atomically remove `qty` of `kind` from a player's inventory.
 * Returns true if the inventory had enough; false otherwise (and changes nothing).
 */
export async function removeItem(
  tx: Prisma.TransactionClient,
  authName: string,
  kind: ItemKind,
  qty: number,
): Promise<boolean> {
  const item = await tx.inventoryItem.findUnique({
    where: { playerAuth_kind: { playerAuth: authName, kind } },
  });
  if (!item || item.qty < qty) return false;
  await tx.inventoryItem.update({
    where: { playerAuth_kind: { playerAuth: authName, kind } },
    data: { qty: { decrement: qty } },
  });
  return true;
}

export async function topByXp(limit = 10): Promise<{ authName: string; level: number; xp: number }[]> {
  return prisma.player.findMany({
    orderBy: { xp: "desc" },
    take: limit,
    select: { authName: true, level: true, xp: true },
  });
}

export interface CombatLogEntry {
  caster: string;
  spellId: string;
  result: CastResult;
  targetName?: string | null;
  targetX?: number | null;
  targetY?: number | null;
  reason?: string | null;
  latencyMs?: number | null;
}

/**
 * Append a row to CombatLog. Errors are swallowed (logged elsewhere) — the
 * combat path should never fail because telemetry is unavailable.
 */
export async function logCast(entry: CombatLogEntry): Promise<void> {
  await prisma.combatLog.create({
    data: {
      caster: entry.caster,
      spellId: entry.spellId,
      result: entry.result,
      targetName: entry.targetName ?? null,
      targetX: entry.targetX ?? null,
      targetY: entry.targetY ?? null,
      reason: entry.reason ?? null,
      latencyMs: entry.latencyMs ?? null,
    },
  });
}
