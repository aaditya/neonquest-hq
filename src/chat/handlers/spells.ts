// /spells               — list every available spell grouped by category
// /spells <category>    — list only spells in that category (or partial match)
//
// At 4 spells the catalog fit on one line; past ~10 the unfiltered output
// scrolls off chat. CP7 adds the category filter + grouping headers.

import { sayTo } from "../../armagetron/commands.js";
import { spell as spellC, info, warn } from "../../armagetron/colors.js";
import { getOrCreatePlayer } from "../../db/repo.js";
import { listSpells } from "../../game/spells/registry.js";
import { ALL_CATEGORIES, type SpellCategory } from "../../game/spells/categories.js";
import type { SpellDef } from "../../game/spells/types.js";

function resolveFilter(token: string | undefined): SpellCategory | "all" | "unknown" {
  if (!token) return "all";
  const lower = token.toLowerCase();
  // Direct match first (e.g. "attack-aoe").
  if ((ALL_CATEGORIES as readonly string[]).includes(lower)) {
    return lower as SpellCategory;
  }
  // Forgiving prefix match — `/spells attack` returns every attack-* spell
  // by treating the token as a substring of the category name.
  const matches = ALL_CATEGORIES.filter((c) => c.includes(lower));
  if (matches.length === 1) return matches[0]!;
  return "unknown";
}

function formatLine(def: SpellDef): string {
  return `${spellC(`/${def.id}`)} ${info(`(${def.manaCost} mana, ${def.cooldownSec}s cd)`)}`;
}

export async function handleSpells(name: string, args: string[]): Promise<void> {
  const p = await getOrCreatePlayer(name);
  const available = listSpells().filter((s) => p.level >= (s.levelGate ?? 0));
  if (available.length === 0) {
    sayTo(name, warn("No spells unlocked yet — gain a level to unlock more."));
    return;
  }

  const filter = resolveFilter(args[0]);
  if (filter === "unknown") {
    sayTo(name, warn(`Unknown category: ${args[0]}. Try one of: ${ALL_CATEGORIES.join(", ")}.`));
    return;
  }

  const filtered = filter === "all" ? available : available.filter((s) => s.category === filter);
  if (filtered.length === 0) {
    sayTo(name, info(`No spells in category ${filter}.`));
    return;
  }

  // Group output by category so headers are predictable. Walk categories
  // in their canonical order; skip empties.
  const byCategory = new Map<SpellCategory, SpellDef[]>();
  for (const s of filtered) {
    const bucket = byCategory.get(s.category) ?? [];
    bucket.push(s);
    byCategory.set(s.category, bucket);
  }

  for (const category of ALL_CATEGORIES) {
    const bucket = byCategory.get(category);
    if (!bucket || bucket.length === 0) continue;
    sayTo(name, info(`-- ${category} --`));
    for (const def of bucket) sayTo(name, formatLine(def));
  }
}
