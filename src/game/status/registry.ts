// Static registry of status definitions. Add a new status by importing its
// def file here and adding it to the `ALL` array.

import { poison } from "./effects/poison.js";
import { overclock } from "./effects/overclock.js";
import { frost } from "./effects/frost.js";
import type { StatusDef, StatusId } from "./types.js";

const ALL: StatusDef[] = [poison, overclock, frost];

export const STATUSES: Partial<Record<StatusId, StatusDef>> = Object.fromEntries(
  ALL.map((s) => [s.id, s]),
) as Partial<Record<StatusId, StatusDef>>;

export function getStatusDef(id: StatusId): StatusDef | undefined {
  return STATUSES[id];
}

export function listStatuses(): StatusDef[] {
  return [...ALL];
}
