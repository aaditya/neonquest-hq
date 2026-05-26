// Per-player position store — a leaf module with NO other game imports.
//
// session.ts used to own this Map directly, but once status effects
// started reading positions (CP18c: overclock/slowed/rooted TELEPORT
// pulses) the cycle session → loot → items → effects → status →
// session broke ESM initialisation of the `applyStatus` const export.
//
// Keeping the position map in a dependency-free module breaks every
// such cycle: session.ts depends on positions.ts (one-way) and so do
// the status effects; neither side sees a partial namespace.

export interface Position {
  x: number;
  y: number;
  /** Seconds since epoch — wall clock at the moment of the GRIDPOS event. */
  t: number;
}

const positions = new Map<string, Position>();

export function setPosition(name: string, x: number, y: number, t: number): void {
  positions.set(name, { x, y, t });
}

export function getPosition(name: string): Position | undefined {
  return positions.get(name);
}

export function deletePosition(name: string): void {
  positions.delete(name);
}
