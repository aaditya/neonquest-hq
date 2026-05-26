// Entry point. Armagetron's SPAWN_SCRIPT runs this process and pipes ladderlog
// events to stdin. Every line we write on stdout is interpreted as a console
// command (see src/armagetron/commands.ts). Logs go to stderr (src/log.ts).

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { parseLine } from "./armagetron/ladderlog.js";
import type { Event } from "./armagetron/types.js";
import { say } from "./armagetron/commands.js";
import { brand } from "./armagetron/colors.js";
import { log } from "./log.js";
import { prisma } from "./db/client.js";
import { handleChat, handleInvalidCommand } from "./chat/router.js";
import {
  onBotEntered,
  onPlayerEntered,
  onPlayerEnteredSpectator,
  onPlayerLeft,
  onRoundStarted,
  setPosition,
} from "./game/session.js";
import { onKill, onSuicide, onTeamkill, onRoundEnded } from "./game/leveling.js";
import { registerManaTicker } from "./game/mana.js";
import { registerStatusTicker } from "./game/status/tick.js";
import { registerLootTicker } from "./game/loot/anchors.js";
import { registerPositionLogFlusher, flush as flushPositionLog } from "./game/position-log/index.js";
import { registerRetentionSweeper } from "./game/retention/index.js";
import { registerBotAutocaster } from "./game/bot-autocaster/index.js";
import { registerLootAnalyticsRefresh } from "./game/loot-analytics/index.js";
import { registerZoneTicker } from "./game/zones/index.js";
import { registerTurboTicker } from "./game/spells/defs/turbo.js";
import { maybeRunProbeAtBoot } from "./diag/probe.js";
import { start as startTick, stop as stopTick } from "./runtime/tick.js";
import { registerQueueFlusher } from "./armagetron/queue.js";

async function dispatch(ev: Event): Promise<void> {
  switch (ev.kind) {
    case "PLAYER_ENTERED_GRID":
      await onPlayerEntered(ev.name, ev.ip, ev.screenName);
      return;
    case "PLAYER_AI_ENTERED":
      onBotEntered(ev.name, ev.screenName);
      return;
    case "PLAYER_ENTERED_SPECTATOR":
      onPlayerEnteredSpectator(ev.name);
      return;
    case "PLAYER_LEFT":
      await onPlayerLeft(ev.name);
      return;
    case "PLAYER_RENAMED":
      // Currently unused — log only. Future: migrate position/onGrid keys.
      return;
    case "PLAYER_GRIDPOS":
      setPosition(ev.name, ev.x, ev.y);
      return;
    case "DEATH_FRAG":
      await onKill(ev.predator, ev.prey);
      return;
    case "DEATH_SUICIDE":
      await onSuicide(ev.name);
      return;
    case "DEATH_TEAMKILL":
      await onTeamkill(ev.predator, ev.prey);
      return;
    case "ROUND_STARTED":
      // everytime.cfg re-INCLUDEs freestyle.sty so spell-driven physics
      // overrides (CYCLE_SPEED, CYCLE_RUBBER) reset automatically. We just
      // need to refill the onGrid set since everyone respawns.
      onRoundStarted();
      return;
    case "ROUND_ENDED":
      await onRoundEnded();
      return;
    case "GAME_END":
      return;
    case "CHAT":
      await handleChat(ev.name, ev.text);
      return;
    case "INVALID_COMMAND":
      await handleInvalidCommand(ev.name, ev.text);
      return;
    case "UNKNOWN":
      log.debug("unknown ladderlog line", { raw: ev.raw });
      return;
  }
}

async function shutdown(reason: string): Promise<void> {
  log.info("shutdown", { reason });
  stopTick();
  // Drain any buffered PositionLog rows before disconnecting. Best-effort;
  // dropping a few sampled positions on a crash isn't catastrophic.
  await flushPositionLog().catch((err: unknown) => log.error("position-log final flush failed", { err: String(err) }));
  await prisma.$disconnect().catch((err: unknown) => log.error("prisma disconnect failed", { err: String(err) }));
  process.exit(0);
}

async function main(): Promise<void> {
  log.info("NeonQuest script online", { node: process.version });
  say(brand("NeonQuest online ") + "— type /help");

  registerQueueFlusher();
  registerManaTicker();
  registerStatusTicker();
  registerLootTicker();
  registerPositionLogFlusher();
  registerRetentionSweeper();
  registerBotAutocaster();
  registerLootAnalyticsRefresh();
  registerZoneTicker();
  registerTurboTicker();
  startTick();

  // CP17 engine probe. Gated on NQ_PROBE_COMMANDS=1 so production never
  // emits the speculative command set. Fires once at boot via the
  // command queue; results land in `docker compose logs armagetron`.
  maybeRunProbeAtBoot();

  // Phase 0 probe: capture every raw ladderlog line to a sibling log file
  // when LOG_LEVEL=debug or NQ_PROBE=1. Lets us see exactly what events the
  // engine emits without depending on our parser's coverage.
  const probeMode = process.env["NQ_PROBE"] === "1" || process.env["LOG_LEVEL"] === "debug";
  const logDir = process.env["LOG_DIR"] ?? "logs";
  const probeStream = probeMode
    ? fs.createWriteStream(path.join(logDir, "ladderlog-raw.log"), { flags: "a" })
    : null;
  if (probeMode) {
    log.info("probe mode enabled — raw ladderlog capture active", {
      file: path.join(logDir, "ladderlog-raw.log"),
    });
  }

  const rl = readline.createInterface({ input: process.stdin, terminal: false });

  // Sequence events: one line in flight at a time. Armagetron is bursty but
  // total throughput is low (a few events/sec at most), and serializing keeps
  // our handlers free of race conditions on shared in-memory state (parties,
  // cooldowns).
  let chain: Promise<void> = Promise.resolve();
  rl.on("line", (line) => {
    if (probeStream) probeStream.write(line + "\n");
    const ev = parseLine(line);
    if (!ev) return;
    chain = chain.then(() =>
      dispatch(ev).catch((err: unknown) => {
        log.error("handler error", { kind: ev.kind, err: err instanceof Error ? err.stack : String(err) });
      }),
    );
  });

  rl.on("close", () => {
    void shutdown("stdin closed");
  });

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void main();
