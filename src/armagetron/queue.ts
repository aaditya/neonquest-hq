// Command queue between emit() and stdout.
//
// Goals (from the plan):
//   * Priority-ordered flushing — gameplay always beats UI, UI always beats FX.
//   * Burst protection — cap how many lines we hand to Armagetron per tick
//     so a chaotic moment can't desync the protocol.
//   * Critical bypass — emergency commands write through immediately, no queue.
//
// Design:
//   * Four priority buckets (Critical bypasses the queue; the other three live
//     here). Each bucket is a FIFO array.
//   * Flush walks buckets in priority order (Gameplay → UI → FX), draining
//     each before moving on, up to MAX_PER_TICK total lines.
//   * The unified tick loop drives flushing. One legitimate consumer of
//     stdout in the entire codebase (alongside log.ts which only writes
//     stderr).

import { register } from "../runtime/tick.js";
import { log } from "../log.js";

export const Priority = {
  /** Bypasses the queue — emergency kicks, anti-cheat actions. */
  Critical: 0,
  /** Real gameplay: KILL, SPAWN_ZONE, CYCLE_* overrides. */
  Gameplay: 1,
  /** Player-facing text: CONSOLE_MESSAGE, SAY. */
  Ui: 2,
  /** Polish: CENTER_MESSAGE, PLAY_SOUND. */
  Fx: 3,
} as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

/** Max lines flushed per tick. Generous default; revisit when measured. */
export const MAX_PER_TICK = 50;

const buckets: [string[], string[], string[]] = [[], [], []];

function bucketFor(priority: Priority): string[] | null {
  switch (priority) {
    case Priority.Gameplay:
      return buckets[0]!;
    case Priority.Ui:
      return buckets[1]!;
    case Priority.Fx:
      return buckets[2]!;
    default:
      return null;
  }
}

function writeLine(line: string): void {
  process.stdout.write(line + "\n");
}

export function enqueue(line: string, priority: Priority): void {
  if (priority === Priority.Critical) {
    writeLine(line);
    return;
  }
  const bucket = bucketFor(priority);
  if (!bucket) {
    log.warn("unknown command priority; routing to UI", { priority });
    buckets[1]!.push(line);
    return;
  }
  bucket.push(line);
}

/**
 * Drain up to MAX_PER_TICK lines in priority order. Called by the tick loop
 * and (in tests) explicitly. Returns the number of lines actually written.
 */
export function flush(maxPerTick = MAX_PER_TICK): number {
  let written = 0;
  for (const bucket of buckets) {
    while (bucket.length > 0 && written < maxPerTick) {
      const line = bucket.shift()!;
      writeLine(line);
      written++;
    }
    if (written >= maxPerTick) break;
  }
  return written;
}

/** Test-only: drop all queued lines. */
export function reset(): void {
  for (const bucket of buckets) bucket.length = 0;
}

/** Test-only: report queued counts per bucket. */
export function size(): { gameplay: number; ui: number; fx: number; total: number } {
  const gameplay = buckets[0]!.length;
  const ui = buckets[1]!.length;
  const fx = buckets[2]!.length;
  return { gameplay, ui, fx, total: gameplay + ui + fx };
}

export function registerQueueFlusher(): void {
  register({ name: "cmd-queue-flush", tick: () => void flush() });
}
