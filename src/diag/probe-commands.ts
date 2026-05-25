// Engine probe catalog (CP17). Each entry is a single console command we
// haven't confirmed the engine accepts. The probe runner emits a marker
// line, then the command, in sequence. Afterwards `docker compose logs
// armagetron` is grepped for `Command X unknown` and the corresponding
// marker locates which probe triggered it.
//
// Each probe is paired with a one-line `note` that records what the
// success/failure tells us about the design space.
//
// Player targeting: we use the seeded `admin` name. The admin Player row
// exists from migration 20260522130611_admin_lowercase, but no human is
// actually logged in at probe time — so per-player commands either:
//   (a) get rejected for "no such command",
//   (b) get accepted but no-op (engine accepts syntax but skips
//       unknown player), or
//   (c) get accepted and warn about the missing player.
// All three outcomes are interpretable from the engine log.

export interface Probe {
  label: string;
  command: string;
  note: string;
}

export const PROBES: Probe[] = [
  // Per-player physics overrides — the highest-value probes. If these
  // work, the status engine doesn't need zone mediation for movement
  // effects.
  {
    label: "cycle-speed-player",
    command: "CYCLE_SPEED admin 50",
    note: "Per-player speed override (status engine direct path)",
  },
  {
    label: "cycle-rubber-player",
    command: "CYCLE_RUBBER admin 20",
    note: "Per-player rubber override (heal-self semantics fix)",
  },
  {
    label: "cycle-brake-player",
    command: "CYCLE_BRAKE admin -40",
    note: "Per-player brake (used by /turbo today; confirms baseline)",
  },
  {
    label: "cycle-delay-player",
    command: "CYCLE_DELAY admin 0.05",
    note: "Per-player turn delay override",
  },
  {
    label: "cycle-invulnerable",
    command: "CYCLE_INVULNERABLE admin",
    note: "Iframe / godmode buff",
  },
  {
    label: "cycle-acceleration-player",
    command: "CYCLE_ACCEL admin 50",
    note: "Per-player acceleration override",
  },

  // Non-death zone types. Useful for buff/utility zones.
  {
    label: "spawn-zone-target",
    command: "SPAWN_ZONE target 200 200 5 -0.5 0 0 false 1 1 0 5 false",
    note: "Non-death zone — already used by loot anchors; confirms baseline",
  },
  {
    label: "spawn-zone-teleport",
    command: "SPAWN_ZONE teleport 200 200 5 -0.5 0 0 false 0 1 1 5 false",
    note: "Teleport zone (mobility-blink unlock)",
  },
  {
    label: "spawn-zone-win",
    command: "SPAWN_ZONE win 200 200 5 -0.5 0 0 false 1 1 1 5 false",
    note: "Win zone (objective-mode primitive)",
  },
  {
    label: "spawn-zone-fortress",
    command: "SPAWN_ZONE fortress 200 200 5 -0.5 0 0 false 0 0 1 5 false",
    note: "Fortress zone (terrain category seed)",
  },
  {
    label: "spawn-zone-ball",
    command: "SPAWN_ZONE ball 200 200 5 -0.5 0 0 false 1 0 1 5 false",
    note: "Ball zone (sumo/objective primitive)",
  },

  // Messaging
  {
    label: "player-message",
    command: "PLAYER_MESSAGE admin probe-whisper",
    note: "True per-player whisper (engine-surface.md flags as silently-dropped)",
  },
  {
    label: "send-message",
    command: "SEND_MESSAGE admin probe-whisper",
    note: "Alt whisper path",
  },
  {
    label: "console-message-player",
    command: "CONSOLE_MESSAGE_PLAYER admin probe-whisper",
    note: "Alt whisper path",
  },
  {
    label: "center-message",
    command: "CENTER_MESSAGE PROBE-OVERLAY",
    note: "Centered overlay (boss telegraph primitive)",
  },

  // Other
  {
    label: "play-sound",
    command: "PLAY_SOUND beep.wav",
    note: "Audio cue (spectacle primitive)",
  },
  {
    label: "teleport",
    command: "TELEPORT admin 100 100",
    note: "Pure teleport command (mobility-blink alternative to zone path)",
  },
  {
    label: "set-position",
    command: "SET_POSITION admin 100 100",
    note: "Alt teleport name",
  },
  {
    label: "respawn-player",
    command: "RESPAWN_PLAYER admin",
    note: "Resurrection category seed",
  },
];
