// Armagetron inline color codes.
//
// Format: `0xRRGGBB` switches the color of subsequent characters; `0xRESETT`
// returns to the default. Codes embed directly in chat / console text.
//
// Palette is deliberately small — consistency across messages matters more
// than expressiveness. Add new entries here when you actually need them.

export const C = {
  reset: "0xRESETT",
  // Brand / UI
  brand: "0x66ccff", // soft blue — welcome banner, server name
  info: "0x9999ff",  // light indigo — neutral informational lines
  // Status
  ok: "0x66ff66",    // green — success messages, level-ups
  warn: "0xffaa00",  // orange — soft warnings, cooldown notices
  err: "0xff5555",   // red — hard errors, not-enough-mana
  // Domain
  spell: "0xff66ff", // magenta — spell casts
  loot: "0xffff66",  // yellow — drops, crafting
  stat: "0x66ffff",  // cyan — stats/leaderboard
  name: "0xffffff",  // white — player names embedded mid-sentence
} as const;

export type ColorKey = keyof typeof C;

/** Wraps a string in a color code and reset suffix. */
export function colorize(text: string, color: string): string {
  return `${color}${text}${C.reset}`;
}

export const brand = (s: string) => colorize(s, C.brand);
export const info = (s: string) => colorize(s, C.info);
export const ok = (s: string) => colorize(s, C.ok);
export const warn = (s: string) => colorize(s, C.warn);
export const err = (s: string) => colorize(s, C.err);
export const spell = (s: string) => colorize(s, C.spell);
export const loot = (s: string) => colorize(s, C.loot);
export const stat = (s: string) => colorize(s, C.stat);
export const name = (s: string) => colorize(s, C.name);
