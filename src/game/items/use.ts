// useItem — the item equivalent of `cast()`. Loads the item, looks up its
// def, runs the def's effects against a CastContext (with `spell` left
// undefined — items aren't spells), then either decrements charges or
// destroys the item with a signed CONSUME transfer.
//
// Errors are caught per-effect so a half-running item still completes its
// consumption side-effects. Identical contract to cast.ts on that front.

import { destroyItem, getPlayer } from "../../db/repo.js";
import { sayTo } from "../../armagetron/commands.js";
import { err, warn } from "../../armagetron/colors.js";
import { log } from "../../log.js";
import { prisma } from "../../db/client.js";
import { getItemDef } from "./registry.js";
import { onGrid } from "../session.js";
import type { CastContext } from "../spells/types.js";

export interface UseItemResult {
  ok: boolean;
  reason?: string;
}

export async function useItem(actor: string, itemId: string): Promise<UseItemResult> {
  const item = await prisma.item.findUnique({ where: { id: itemId } });
  if (!item) {
    sayTo(actor, err("That item is gone."));
    return { ok: false, reason: "no item" };
  }
  if (item.ownerAuth !== actor) {
    sayTo(actor, err("That item isn't yours."));
    return { ok: false, reason: "wrong owner" };
  }
  const def = getItemDef(item.defId);
  if (!def) {
    log.warn("unknown item def", { itemId, defId: item.defId });
    sayTo(actor, err("This item has no known type."));
    return { ok: false, reason: "unknown def" };
  }

  const player = await getPlayer(actor);
  if (!player) {
    sayTo(actor, err("Player record missing. Reconnect."));
    return { ok: false, reason: "no player" };
  }

  const ctx: CastContext = {
    caster: actor,
    casterLevel: player.level,
    // Items default to self-target. A future "throw potion at" mechanic
    // would resolve a different target here.
    target: { kind: "single", player: actor, point: null },
    // Note `spell` is intentionally omitted — items aren't spells. The
    // counter primitive guards against this; everything else is spell-
    // agnostic. See src/game/spells/types.ts.
  };

  if (def.kind !== "consumable" && !onGrid.has(actor)) {
    // Consumables can be used in spectator mode (cosmetic restoration);
    // wands etc. should require being on the grid. Cheap defensive gate.
    sayTo(actor, warn("Get on the grid to use that."));
    return { ok: false, reason: "not on grid" };
  }

  for (const effect of def.effects) {
    try {
      await effect(ctx);
    } catch (e: unknown) {
      log.error("item effect error", { def: def.id, itemId, err: e instanceof Error ? e.stack : String(e) });
    }
  }

  if (def.kind === "consumable") {
    await destroyItem({ itemId, fromAuth: actor, reason: "CONSUME" });
  } else if (typeof item.charges === "number") {
    // Decrement; if drained, destroy with a CONSUME transfer.
    if (item.charges <= 1) {
      await destroyItem({ itemId, fromAuth: actor, reason: "CONSUME" });
    } else {
      await prisma.item.update({ where: { id: itemId }, data: { charges: item.charges - 1 } });
    }
  }

  return { ok: true };
}
