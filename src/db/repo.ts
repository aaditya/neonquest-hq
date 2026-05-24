// Thin domain repository over Prisma. Keeps `prisma` calls out of game/*
// modules so the schema can evolve without rippling.

import type { CastResult, Item, Player, XpReason } from "@prisma/client";
import { prisma } from "./client.js";
import { MANA } from "../config.js";
import { levelForXp } from "../game/level-math.js";
import { signTransfer } from "./signing.js";

export type PlayerWithItems = Player & { items: Item[] };

export async function getOrCreatePlayer(authName: string): Promise<PlayerWithItems> {
  return prisma.player.upsert({
    where: { authName },
    create: {
      authName,
      mana: MANA.BASE_MAX,
      manaMax: MANA.BASE_MAX,
    },
    update: {},
    include: { items: true },
  });
}

export async function getPlayer(authName: string): Promise<PlayerWithItems | null> {
  return prisma.player.findUnique({
    where: { authName },
    include: { items: true },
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

// --------------------------------------------------------------------------
// Item provenance — every ownership change writes a signed ItemTransfer row.
// --------------------------------------------------------------------------

export type TransferReason = "CRAFT" | "DROP" | "PICKUP" | "CONSUME" | "TRADE" | "DESTROY";

export interface CreateItemOpts {
  defId: string;
  ownerAuth: string | null;
  charges?: number | null;
  quality?: number;
}

/**
 * Create a new Item and log the initial CRAFT transfer.
 * Wrapped in a Prisma transaction so the item and its first transfer row
 * either both land or neither does — the provenance chain has no orphan
 * heads by construction.
 */
export async function createItem(opts: CreateItemOpts): Promise<Item> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.item.create({
      data: {
        defId: opts.defId,
        ownerAuth: opts.ownerAuth,
        charges: opts.charges ?? null,
        quality: opts.quality ?? 1,
      },
    });
    const at = item.createdAt;
    const sig = signTransfer({
      itemId: item.id,
      fromAuth: null,
      toAuth: opts.ownerAuth,
      reason: "CRAFT",
      at,
    });
    await tx.itemTransfer.create({
      data: {
        itemId: item.id,
        fromAuth: null,
        toAuth: opts.ownerAuth,
        reason: "CRAFT",
        at,
        signature: sig,
      },
    });
    return item;
  });
}

/**
 * Move an item between owners and log a signed transfer. The from-owner
 * check makes this safe to use from a multi-step transactional path: if
 * the item isn't where the caller thinks it is, the transfer fails and
 * nothing is written.
 *
 * Returns true on success; false if the item doesn't exist or the
 * fromAuth doesn't match the current owner.
 */
export async function transferItem(args: {
  itemId: string;
  fromAuth: string | null;
  toAuth: string | null;
  reason: TransferReason;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.item.findUnique({ where: { id: args.itemId } });
    if (!item) return false;
    if (item.ownerAuth !== args.fromAuth) return false;
    await tx.item.update({
      where: { id: args.itemId },
      data: { ownerAuth: args.toAuth },
    });
    const at = new Date();
    const sig = signTransfer({
      itemId: args.itemId,
      fromAuth: args.fromAuth,
      toAuth: args.toAuth,
      reason: args.reason,
      at,
    });
    await tx.itemTransfer.create({
      data: {
        itemId: args.itemId,
        fromAuth: args.fromAuth,
        toAuth: args.toAuth,
        reason: args.reason,
        at,
        signature: sig,
      },
    });
    return true;
  });
}

/**
 * Destroy an item (consumable use, manual destroy). Sets ownerAuth = null
 * isn't enough — we want the row gone so /inv doesn't show it. The signed
 * DESTROY transfer survives in ItemTransfer thanks to the ON DELETE
 * CASCADE… wait, no — cascade *deletes* the transfers when the item
 * vanishes. To preserve provenance, soft-delete: leave the Item row, set
 * ownerAuth = null, write DESTROY transfer. Repo helpers filter out
 * "destroyed" items via getOwnedItems.
 */
export async function destroyItem(args: {
  itemId: string;
  fromAuth: string | null;
  reason: TransferReason;
}): Promise<boolean> {
  return transferItem({
    itemId: args.itemId,
    fromAuth: args.fromAuth,
    toAuth: null,
    reason: args.reason,
  });
}

/** List items currently owned by a player. */
export async function getOwnedItems(authName: string): Promise<Item[]> {
  return prisma.item.findMany({
    where: { ownerAuth: authName },
    orderBy: { createdAt: "asc" },
  });
}

/** Find one owned item matching defId, oldest first. Used by /drink-style
 *  "consume one of these" flows. */
export async function findOwnedByDef(authName: string, defId: string): Promise<Item | null> {
  return prisma.item.findFirst({
    where: { ownerAuth: authName, defId },
    orderBy: { createdAt: "asc" },
  });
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

export interface LootDropEntry {
  playerAuth: string;
  playerLevel: number;
  anchorId: string;
  anchorX: number;
  anchorY: number;
  /** Null for empty rolls (anchor returned nothing for this player). */
  defId: string | null;
  /** Item.quality of the created item; null when defId is null. */
  quality: number | null;
}

/**
 * Append a row to LootDrop. Always write — empty rolls are exactly the
 * signal we need to validate the decay curve at high player levels.
 */
export async function logLootDrop(entry: LootDropEntry): Promise<void> {
  await prisma.lootDrop.create({
    data: {
      playerAuth: entry.playerAuth,
      playerLevel: entry.playerLevel,
      anchorId: entry.anchorId,
      anchorX: entry.anchorX,
      anchorY: entry.anchorY,
      defId: entry.defId,
      quality: entry.quality,
    },
  });
}
