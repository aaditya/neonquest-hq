#!/usr/bin/env node
// CP17 — Engine probe log parser.
//
// Reads the engine log on stdin (pipe in `docker compose logs armagetron`)
// and our neonquest.log to determine which probes the engine accepted vs
// rejected. The probe runner emits `__NQ_PROBE_BEGIN <label>__` markers
// before each speculative command; we walk the log in order, and any
// `Command FOO unknown` line that follows a marker (before the next
// marker or `__NQ_PROBE_DONE__`) is attributed to that probe.
//
// Usage:
//   docker compose logs armagetron | node scripts/parse-probe-results.mjs
//
// Or to read from a file:
//   node scripts/parse-probe-results.mjs --engine engine.log
//
// Exit codes:
//   0 — parsed successfully (some probes may have been rejected; that's
//       expected and not an error here).
//   1 — IO error or markers missing entirely.

import fs from "node:fs";
import readline from "node:readline";

const argv = process.argv.slice(2);

function arg(name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
}

const enginePath = arg("--engine");
const input = enginePath
  ? fs.createReadStream(enginePath, "utf8")
  : process.stdin;

const rl = readline.createInterface({ input });

const MARKER_BEGIN = /__NQ_PROBE_BEGIN ([\w-]+)__/;
const MARKER_DONE = /__NQ_PROBE_DONE__/;
// Armagetron's rejection format: "Command FOO unknown" (also "Unknown command FOO").
const REJECTION = /(?:Command (\w+) unknown|Unknown command (\w+))/;

let activeLabel = null;
const rejections = new Map(); // label -> string[] reason lines
const observedLabels = new Set();
let doneSeen = false;

for await (const raw of rl) {
  const line = raw.toString();

  const begin = line.match(MARKER_BEGIN);
  if (begin) {
    activeLabel = begin[1];
    observedLabels.add(activeLabel);
    continue;
  }
  if (MARKER_DONE.test(line)) {
    doneSeen = true;
    activeLabel = null;
    continue;
  }
  const reject = line.match(REJECTION);
  if (reject && activeLabel) {
    const list = rejections.get(activeLabel) ?? [];
    list.push(line.trim());
    rejections.set(activeLabel, list);
  }
}

if (observedLabels.size === 0) {
  console.error("[probe parser] no probe markers found in input. Did NQ_PROBE_COMMANDS=1 propagate?");
  process.exit(1);
}

console.log("# Engine probe results\n");
console.log(`Probes observed: ${observedLabels.size}`);
console.log(`Markers complete: ${doneSeen ? "yes" : "no"}\n`);

const accepted = [];
const rejected = [];
for (const label of observedLabels) {
  if (rejections.has(label)) {
    rejected.push({ label, reasons: rejections.get(label) });
  } else {
    accepted.push(label);
  }
}

console.log(`## Accepted (${accepted.length})`);
console.log("");
for (const label of accepted) console.log(`- ${label}`);

console.log(`\n## Rejected (${rejected.length})`);
console.log("");
for (const { label, reasons } of rejected) {
  console.log(`- ${label}`);
  for (const r of reasons) console.log(`    ${r}`);
}
