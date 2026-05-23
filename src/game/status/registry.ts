// Static registry of the 12 canonical status definitions. Add a new
// status by importing its def file here and listing it in ALL.

import { bleed } from "./effects/bleed.js";
import { confused } from "./effects/confused.js";
import { doom } from "./effects/doom.js";
import { manaBurn } from "./effects/mana-burn.js";
import { marked } from "./effects/marked.js";
import { overclock } from "./effects/overclock.js";
import { phased } from "./effects/phased.js";
import { poison } from "./effects/poison.js";
import { rooted } from "./effects/rooted.js";
import { silenced } from "./effects/silenced.js";
import { slowed } from "./effects/slowed.js";
import { warded } from "./effects/warded.js";
import type { StatusDef, StatusId } from "./types.js";

const ALL: StatusDef[] = [
  // dot
  poison, manaBurn, bleed,
  // cc
  silenced, rooted,
  // debuff
  slowed, confused,
  // buff
  overclock, warded, phased,
  // hex
  doom, marked,
];

export const STATUSES: Partial<Record<StatusId, StatusDef>> = Object.fromEntries(
  ALL.map((s) => [s.id, s]),
) as Partial<Record<StatusId, StatusDef>>;

export function getStatusDef(id: StatusId): StatusDef | undefined {
  return STATUSES[id];
}

export function listStatuses(): StatusDef[] {
  return [...ALL];
}

export function listStatusIds(): StatusId[] {
  return ALL.map((s) => s.id);
}
