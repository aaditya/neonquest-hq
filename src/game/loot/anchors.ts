// Loot anchors — fixed pickup spots on the freestyle map.
//
// Each anchor has an (x, y, radius) and an availability flag. When a player's
// PLAYER_GRIDPOS lands inside the radius and the anchor is available, we
// roll one item from the drop-table, deliver it, and put the anchor on a
// cooldown. After respawnMs the anchor is available again.
//
// Visual: a pulsing target zone is re-emitted every REFRESH_EVERY_MS while
// the anchor is available. The zone is decorative — pickup logic runs
// against our own proximity check, not the engine's zone collision. When an
// anchor is in cooldown we stop refreshing the visual; the in-flight zone
// finishes its shrink and the spot looks empty.

import { createItem, getPlayer, logLootDrop } from "../../db/repo.js";
import { sayTo, emit } from "../../armagetron/commands.js";
import { loot, info } from "../../armagetron/colors.js";
import { register } from "../../runtime/tick.js";
import { active } from "../session.js";
import { rollLoot } from "./drop-table.js";
import { log } from "../../log.js";

export interface LootAnchor {
  id: string;
  x: number;
  y: number;
  radius: number;
  respawnMs: number;
}

// Freestyle arena is roughly 400×400 centred on (200, 200) — see spawn-zone.ts.
// Four mid-quadrant anchors + one centre give every player a spot reachable
// from spawn without exposing them to all the others at once.
const ANCHORS: LootAnchor[] = [
  { id: "anchor-nw",  x: 120, y: 280, radius: 8, respawnMs: 30_000 },
  { id: "anchor-ne",  x: 280, y: 280, radius: 8, respawnMs: 30_000 },
  { id: "anchor-sw",  x: 120, y: 120, radius: 8, respawnMs: 30_000 },
  { id: "anchor-se",  x: 280, y: 120, radius: 8, respawnMs: 30_000 },
  { id: "anchor-mid", x: 200, y: 200, radius: 6, respawnMs: 60_000 },
];

const REFRESH_EVERY_MS = 4_000;
const VISUAL_RADIUS = 4;
// Shrink rate matched to refresh cadence: a fresh zone reaches zero just as
// the next pulse spawns, so the marker pulses smoothly rather than stacking.
const VISUAL_GROWTH = -(VISUAL_RADIUS / (REFRESH_EVERY_MS / 1000));

const available = new Map<string, boolean>();
const respawnTimers = new Map<string, NodeJS.Timeout>();

function initState(): void {
  for (const t of respawnTimers.values()) clearTimeout(t);
  respawnTimers.clear();
  available.clear();
  for (const a of ANCHORS) available.set(a.id, true);
}
initState();

export function listAnchors(): readonly LootAnchor[] {
  return ANCHORS;
}

export function isAvailable(id: string): boolean {
  return available.get(id) ?? false;
}

/** Test-only: reset all anchor state. */
export function resetAnchors(): void {
  initState();
}

/**
 * Called from session.setPosition on every PLAYER_GRIDPOS. Fire-and-forget
 * — the caller doesn't await; we capture errors locally.
 */
export function onPosition(name: string, x: number, y: number): void {
  if (!active.has(name)) return;
  for (const a of ANCHORS) {
    if (!isAvailable(a.id)) continue;
    const dx = x - a.x;
    const dy = y - a.y;
    if (dx * dx + dy * dy > a.radius * a.radius) continue;
    void triggerPickup(name, a).catch((err: unknown) => {
      log.error("loot pickup failed", { name, anchor: a.id, err: String(err) });
    });
    return; // one pickup per position update
  }
}

async function triggerPickup(name: string, anchor: LootAnchor): Promise<void> {
  // Reserve the anchor *before* the async DB work so a burst of GRIDPOS
  // events for the same player can't double-pick.
  available.set(anchor.id, false);
  const timer = setTimeout(() => {
    available.set(anchor.id, true);
    respawnTimers.delete(anchor.id);
  }, anchor.respawnMs);
  // Don't pin the event loop on respawn timers.
  timer.unref?.();
  respawnTimers.set(anchor.id, timer);

  const player = await getPlayer(name);
  if (!player) return;
  const def = rollLoot(player.level);
  let createdQuality: number | null = null;
  if (def) {
    const item = await createItem({ defId: def.id, ownerAuth: name });
    createdQuality = item.quality;
    sayTo(name, loot(`Loot: ${def.name}.`));
    log.info("loot drop", { player: name, anchor: anchor.id, def: def.id, level: player.level });
  } else {
    sayTo(name, info("The anchor was empty."));
    log.debug("loot empty", { player: name, anchor: anchor.id, level: player.level });
  }
  // CP9: telemetry — fire-and-forget; the loot path must not fail on a
  // telemetry write outage. Both successful and empty rolls land so the
  // drop-rate denominator stays accurate.
  logLootDrop({
    playerAuth: name,
    playerLevel: player.level,
    anchorId: anchor.id,
    anchorX: anchor.x,
    anchorY: anchor.y,
    defId: def?.id ?? null,
    quality: createdQuality,
  }).catch((err: unknown) => {
    log.error("loot-drop log write failed", { player: name, anchor: anchor.id, err: String(err) });
  });
}

function emitVisual(anchor: LootAnchor): void {
  emit({
    kind: "SPAWN_ZONE",
    zoneKind: "target",
    x: anchor.x,
    y: anchor.y,
    radius: VISUAL_RADIUS,
    growth: VISUAL_GROWTH,
    xdir: 0,
    ydir: 0,
    bounce: false,
    // Loot palette: matches colors.ts `loot` yellow.
    r: 15,
    g: 15,
    b: 4,
    penetrates: true,
  });
}

function lootTick(): void {
  for (const a of ANCHORS) {
    if (!isAvailable(a.id)) continue;
    emitVisual(a);
  }
}

export function registerLootTicker(): void {
  register({ name: "loot-anchors", everyMs: REFRESH_EVERY_MS, tick: lootTick });
}
