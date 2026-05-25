// Engine probe runner (CP17).
//
// When `NQ_PROBE_COMMANDS=1` is set, emit each speculative command in
// PROBES with a recognisable marker line preceding it. Outputs both the
// command to stdout (where the engine consumes it) and a structured
// log line to stderr (for correlation after the fact).
//
// Marker format: `CONSOLE_MESSAGE __NQ_PROBE_BEGIN <label>__`. After the
// probe set finishes a final `__NQ_PROBE_DONE__` marker is emitted.
//
// To run:
//
//   1. Set `NQ_PROBE_COMMANDS=1` in the host environment.
//   2. `docker compose up -d --build` to (re)start with the env propagated.
//   3. After 30–60s for the engine to boot, read `docker compose logs
//      armagetron` and look for `Command X unknown` lines.
//   4. `node scripts/parse-probe-results.mjs` correlates the engine log
//      with the probe markers and prints a verdict per probe.
//
// Why fire once at boot instead of a `/probe` admin chat handler: the
// probe set should run automatically and produce reproducible artefacts
// without a human-in-the-loop. The chat-driven version would need an
// authenticated admin sat in front of a client.

import { emit } from "../armagetron/commands.js";
import { log } from "../log.js";
import { PROBES, type Probe } from "./probe-commands.js";

const ENABLED_VAR = "NQ_PROBE_COMMANDS";

/**
 * Emit each probe with a marker line. Synchronous — the command queue
 * handles ordering. Logs each emission to stderr for post-hoc correlation.
 *
 * Returns the number of probes fired so tests can assert the catalog
 * shape without watching stdout.
 */
export function runProbeSet(probes: readonly Probe[] = PROBES): number {
  log.info("engine probe — start", { count: probes.length });
  for (const p of probes) {
    emit({ kind: "CONSOLE_MESSAGE", message: `__NQ_PROBE_BEGIN ${p.label}__` });
    emit({ kind: "RAW", line: p.command });
    log.info("engine probe — emit", { label: p.label, command: p.command, note: p.note });
  }
  emit({ kind: "CONSOLE_MESSAGE", message: "__NQ_PROBE_DONE__" });
  log.info("engine probe — done", { count: probes.length });
  return probes.length;
}

/** Trigger the probe at boot iff the env flag is set. */
export function maybeRunProbeAtBoot(): boolean {
  if (process.env[ENABLED_VAR] !== "1") return false;
  runProbeSet();
  return true;
}
